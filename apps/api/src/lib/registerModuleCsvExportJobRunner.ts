import { PassThrough } from "node:stream";
import { buildTenantExportFilename } from "@mms/contracts";
import {
  saveExportArtifact,
  saveStreamedExportArtifact,
} from "../services/exportArtifactService.js";
import { registerBackgroundJobRunner } from "../services/backgroundJobWorkerService.js";
import { uploadStreamToStorage, resolveTenantExportKey } from "../config/storage.js";
import { deleteStorageObject } from "../config/storage.js";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";

/**
 * Exports up to this size are kept inline in the DB-backed artifact registry instead of
 * blob storage, so the download never depends on the API and worker processes sharing a
 * filesystem/bucket view (a cross-process blob miss surfaced as "Export file not found").
 */
const INLINE_ARTIFACT_MAX_BYTES = 512 * 1024;

export type ModuleCsvExportJobPayload = {
  query?: unknown;
  columns?: unknown;
  filename?: string;
  label?: string;
  viewerRole: string;
  allowDeleted?: boolean;
};

export type RegisterModuleCsvExportJobRunnerOptions = {
  moduleId: string;
  /** Background job kind suffix; defaults to `export` (e.g. `export-ledger`). */
  kind?: string;
  entityNounPlural: string;
  buildExport: (
    query: Record<string, unknown>,
    options: {
      columns?: unknown;
      filename?: string;
      viewerRole: string;
      allowDeleted?: boolean;
    },
    tenant?: string,
    /** Abort signal for long paged builds; a builder that ignores it is still bounded by the deadline. */
    signal?: AbortSignal,
  ) => Promise<{ csv: string; filename: string; count: number }>;
  /**
   * Optional streaming generator. When provided, the runner streams the CSV to
   * blob storage (S3/local) instead of buffering the whole artifact in memory,
   * then stores only the storage key. Falls back to the buffered `buildExport`
   * path when absent.
   */
  generateStreamChunks?: (
    query: Record<string, unknown>,
    options: {
      columns?: unknown;
      filename?: string;
      viewerRole: string;
      allowDeleted?: boolean;
    },
    tenant?: string,
  ) => AsyncGenerator<string, { count: number; filename: string }, undefined>;
};

/** Streams a CSV generator to storage and records the keyed artifact. */
async function streamCsvToStorage(
  ctx: { tenant: string; userId: string; jobId: string; signal?: AbortSignal },
  exportPayload: ModuleCsvExportJobPayload,
  options: RegisterModuleCsvExportJobRunnerOptions,
): Promise<{ filename: string; count: number }> {
  throwIfBackgroundJobAborted(ctx.signal);
  const passThrough = new PassThrough();
  const rawFallback = exportPayload.filename?.trim() || "export.csv";
  const fallbackFilename = buildTenantExportFilename(ctx.tenant, rawFallback);
  const filename = fallbackFilename.toLowerCase().endsWith(".csv")
    ? fallbackFilename
    : `${fallbackFilename}.csv`;
  const key = resolveTenantExportKey(ctx.tenant, filename);
  const uploadPromise = uploadStreamToStorage(
    ctx.tenant,
    key,
    passThrough,
    "text/csv; charset=utf-8",
    { signal: ctx.signal },
  );

  const generator = options.generateStreamChunks!(
    (exportPayload.query ?? {}) as Record<string, unknown>,
    {
      columns: exportPayload.columns,
      filename,
      viewerRole: exportPayload.viewerRole,
      allowDeleted: exportPayload.allowDeleted === true,
    },
    ctx.tenant,
  );

  try {
    // Keep a bounded copy of the stream so small exports can be stored inline.
    let inlineChunks: string[] | null = [];
    let inlineBytes = 0;
    let step = await generator.next();
    while (!step.done) {
      throwIfBackgroundJobAborted(ctx.signal);
      if (inlineChunks) {
        inlineBytes += Buffer.byteLength(step.value, "utf8");
        if (inlineBytes <= INLINE_ARTIFACT_MAX_BYTES) inlineChunks.push(step.value);
        else inlineChunks = null;
      }
      if (!passThrough.write(step.value)) {
        // Apply backpressure so the in-memory buffer stays bounded to a few chunks.
        await new Promise<void>((resolve) => passThrough.once("drain", () => resolve()));
      }
      step = await generator.next();
    }
    throwIfBackgroundJobAborted(ctx.signal);
    const meta = step.value; // { count, filename }
    passThrough.end();
    const result = await uploadPromise;
    const artifactFilename = meta?.filename || filename;

    if (inlineChunks) {
      await saveExportArtifact(ctx.userId, ctx.jobId, inlineChunks.join(""), artifactFilename);
      // The inline copy is authoritative; the blob is no longer referenced.
      await deleteStorageObject(result.key, result.storageType).catch(() => undefined);
      return { filename: artifactFilename, count: meta?.count ?? 0 };
    }

    await saveStreamedExportArtifact(ctx.userId, ctx.jobId, {
      key: result.key,
      storageType: result.storageType,
      filename: artifactFilename,
      contentType: "text/csv; charset=utf-8",
    });

    return { filename: artifactFilename, count: meta?.count ?? 0 };
  } catch (error) {
    // Ensure the stream and upload settle so no handle leaks on error (mirrors
    // streamTableToExcel). Without this, a generator error leaves the
    // passThrough open and the uploadPromise pending forever.
    passThrough.destroy(error instanceof Error ? error : new Error(String(error)));
    await uploadPromise.catch(() => {});
    throw error;
  }
}

/** Register `${moduleId}:export` CSV background job runner (Contacts/Students). */
export function registerModuleCsvExportJobRunner(
  options: RegisterModuleCsvExportJobRunnerOptions,
): void {
  registerBackgroundJobRunner(
    `${options.moduleId}:${options.kind ?? "export"}`,
    async (payload, ctx) => {
      const exportPayload = payload as ModuleCsvExportJobPayload;
      // Re-scope to the current role/delete permission (resolved at execution) — never
      // trust the enqueue-time snapshot when the role may have changed while queued.
      const resolvedPayload: ModuleCsvExportJobPayload = {
        ...exportPayload,
        viewerRole: ctx.viewerRole ?? exportPayload.viewerRole,
        allowDeleted: ctx.allowDeleted ?? exportPayload.allowDeleted === true,
      };
      throwIfBackgroundJobAborted(ctx.signal);
      await ctx.updateProgress(0, 1);
      throwIfBackgroundJobAborted(ctx.signal);

      let count: number;
      if (options.generateStreamChunks) {
        const result = await streamCsvToStorage(ctx, resolvedPayload, options);
        count = result.count;
      } else {
        const rawFallback = resolvedPayload.filename?.trim() || "export.csv";
        const targetFilename = buildTenantExportFilename(ctx.tenant, rawFallback);
        const result = await options.buildExport(
          (resolvedPayload.query ?? {}) as Record<string, unknown>,
          {
            columns: resolvedPayload.columns,
            filename: targetFilename,
            viewerRole: resolvedPayload.viewerRole,
            allowDeleted: resolvedPayload.allowDeleted === true,
          },
          ctx.tenant,
          ctx.signal,
        );
        throwIfBackgroundJobAborted(ctx.signal);
        count = result.count;
        await saveExportArtifact(ctx.userId, ctx.jobId, result.csv, result.filename);
      }

      throwIfBackgroundJobAborted(ctx.signal);
      await ctx.complete({
        label: exportPayload.label ?? `Exported ${count} ${options.entityNounPlural}`,
        progress: { current: count, total: count },
        hasDownload: true,
      });
    },
  );
}
