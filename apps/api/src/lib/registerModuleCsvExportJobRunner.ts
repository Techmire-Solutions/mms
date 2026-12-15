import { buildTenantExportFilename, type ExportFormat, type WorkspaceRole } from "@mms/contracts";
import { saveExportArtifact } from "../services/exportArtifactService.js";
import { registerBackgroundJobRunner } from "../services/backgroundJobWorkerService.js";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";
import { resolveExportFormat, streamExportToStorage } from "./moduleExportJobStreaming.js";

export type ModuleCsvExportJobPayload = {
  query?: unknown;
  columns?: unknown;
  filename?: string;
  label?: string;
  language?: string;
  format?: ExportFormat;
  viewerRole: string;
  allowDeleted?: boolean;
};

export type RegisterModuleCsvExportJobRunnerOptions = {
  moduleId: string;
  /** Background job kind suffix; defaults to `export` (e.g. `export-ledger`). */
  kind?: string;
  entityNounPlural: string;
  /** Formats this module can stream; defaults to CSV only. */
  formats?: readonly ExportFormat[];
  buildExport: (
    query: Record<string, unknown>,
    options: {
      columns?: unknown;
      filename?: string;
      language?: string;
      viewerRole: string;
      roleCatalog?: readonly WorkspaceRole[];
      allowDeleted?: boolean;
    },
    tenant?: string,
    /** Abort signal for long paged builds; a builder that ignores it is still bounded by the deadline. */
    signal?: AbortSignal,
  ) => Promise<{ csv: string; filename: string; count: number }>;
  /**
   * Optional streaming generator. When provided, the runner streams the selected
   * format (CSV/JSON/XLSX) to blob storage (S3/local) instead of buffering the whole
   * artifact in memory, then stores only the storage key. Falls back to the buffered
   * `buildExport` path for CSV when absent.
   */
  generateStreamChunks?: (
    query: Record<string, unknown>,
    options: {
      columns?: unknown;
      filename?: string;
      language?: string;
      format?: ExportFormat;
      /** Optional running row count; streaming modules with an unknown total report zero. */
      onProgress?: (current: number) => void;
      viewerRole: string;
      roleCatalog?: readonly WorkspaceRole[];
      allowDeleted?: boolean;
    },
    tenant?: string,
  ) => AsyncGenerator<string | Uint8Array, { count: number; filename: string }, undefined>;
};

/** Register `${moduleId}:export` background job runner (CSV by default, JSON/XLSX when declared). */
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

      const format = resolveExportFormat(resolvedPayload.format);
      const supportedFormats = options.formats ?? ["csv"];
      if (!supportedFormats.includes(format)) {
        throw new Error(
          `Export format "${format}" is not supported for module "${options.moduleId}"`,
        );
      }
      if (format !== "csv" && !options.generateStreamChunks) {
        throw new Error(
          `Export format "${format}" requires a streaming generator for module "${options.moduleId}"`,
        );
      }

      let count: number;
      if (options.generateStreamChunks) {
        const result = await streamExportToStorage(ctx, resolvedPayload, options, format);
        count = result.count;
      } else {
        const rawFallback = resolvedPayload.filename?.trim() || "export.csv";
        const targetFilename = buildTenantExportFilename(ctx.tenant, rawFallback);
        const result = await options.buildExport(
          (resolvedPayload.query ?? {}) as Record<string, unknown>,
          {
            columns: resolvedPayload.columns,
            filename: targetFilename,
            language: resolvedPayload.language,
            viewerRole: resolvedPayload.viewerRole,
            roleCatalog: ctx.roleCatalog,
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
