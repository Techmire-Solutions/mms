import { createHash } from "node:crypto";
import { PassThrough } from "node:stream";
import { buildTenantExportFilename, type ExportFormat, type WorkspaceRole } from "@mms/contracts";
import {
  saveExportArtifact,
  saveStreamedExportArtifact,
} from "../services/exportArtifactService.js";
import { uploadStreamToStorage, resolveTenantExportKey } from "../config/storage.js";
import { deleteStorageObject } from "../config/storage.js";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";
import {
  CsvExportLimitError,
  MODULE_STREAM_EXPORT_MAX_BYTES,
  MODULE_STREAM_EXPORT_MAX_ROWS,
} from "@mms/be-core/jobs/exports";
import type {
  ModuleCsvExportJobPayload,
  RegisterModuleCsvExportJobRunnerOptions,
} from "./registerModuleCsvExportJobRunner.js";

/**
 * Exports up to this size are kept inline in the DB-backed artifact registry instead of
 * blob storage, so the download never depends on the API and worker processes sharing a
 * filesystem/bucket view (a cross-process blob miss surfaced as "Export file not found").
 * Binary formats (Excel) are kept inline too, base64-encoded.
 */
const INLINE_ARTIFACT_MAX_BYTES = 512 * 1024;

type ExportFormatInfo = {
  contentType: string;
  extension: ".csv" | ".json" | ".xlsx";
  label: string;
  inlineText: boolean;
};

const EXPORT_FORMAT_INFO: Record<ExportFormat, ExportFormatInfo> = {
  csv: {
    contentType: "text/csv; charset=utf-8",
    extension: ".csv",
    label: "CSV",
    inlineText: true,
  },
  json: {
    contentType: "application/json; charset=utf-8",
    extension: ".json",
    label: "JSON",
    inlineText: true,
  },
  xlsx: {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: ".xlsx",
    label: "XLSX",
    inlineText: false,
  },
};

export function resolveExportFormat(value: unknown): ExportFormat {
  if (value === undefined) return "csv";
  if (value === "csv" || value === "json" || value === "xlsx") return value;
  throw new Error(`Unsupported export format "${String(value)}"`);
}

function withExportExtension(rawFilename: string, format: ExportFormat): string {
  const extension = EXPORT_FORMAT_INFO[format].extension;
  const stripped = rawFilename.replace(/\.(csv|json|xlsx)$/i, "");
  return stripped.toLowerCase().endsWith(extension) ? stripped : `${stripped}${extension}`;
}

/** Streams a format-aware generator to storage and records the keyed artifact. */
export async function streamExportToStorage(
  ctx: {
    tenant: string;
    userId: string;
    jobId: string;
    signal?: AbortSignal;
    roleCatalog?: readonly WorkspaceRole[];
    updateProgress: (current: number, total: number) => Promise<void>;
  },
  exportPayload: ModuleCsvExportJobPayload,
  options: RegisterModuleCsvExportJobRunnerOptions,
  format: ExportFormat,
): Promise<{ filename: string; count: number }> {
  throwIfBackgroundJobAborted(ctx.signal);
  const formatInfo = EXPORT_FORMAT_INFO[format];
  const passThrough = new PassThrough();
  const rawFallback = exportPayload.filename?.trim() || `export${formatInfo.extension}`;
  const fallbackFilename = buildTenantExportFilename(
    ctx.tenant,
    withExportExtension(rawFallback, format),
  );
  const key = resolveTenantExportKey(ctx.tenant, fallbackFilename);
  const uploadPromise = uploadStreamToStorage(
    ctx.tenant,
    key,
    passThrough,
    formatInfo.contentType,
    { signal: ctx.signal },
  );

  let progressChain: Promise<void> = Promise.resolve();
  let lastReportedCurrent = -1;
  let lastReportedAt = 0;
  const reportProgress = (current: number) => {
    if (current <= lastReportedCurrent) return;
    const now = Date.now();
    if (
      lastReportedCurrent >= 0 &&
      current - lastReportedCurrent < 500 &&
      now - lastReportedAt < 1000
    ) {
      return;
    }
    lastReportedCurrent = current;
    lastReportedAt = now;
    progressChain = progressChain.then(() => ctx.updateProgress(current, 0)).catch(() => undefined);
  };

  const generator = options.generateStreamChunks!(
    (exportPayload.query ?? {}) as Record<string, unknown>,
    {
      columns: exportPayload.columns,
      filename: fallbackFilename,
      language: exportPayload.language,
      format,
      onProgress: reportProgress,
      viewerRole: exportPayload.viewerRole,
      roleCatalog: ctx.roleCatalog,
      allowDeleted: exportPayload.allowDeleted === true,
    },
    ctx.tenant,
  );

  try {
    // Keep a bounded copy so small exports can be stored inline (text as-is, binary as bytes).
    let inlineChunks: string[] | null = formatInfo.inlineText ? [] : null;
    let inlineBinary: Buffer[] | null = formatInfo.inlineText ? null : [];
    let inlineBytes = 0;
    let totalBytes = 0;
    const hash = createHash("sha256");
    let step = await generator.next();
    while (!step.done) {
      throwIfBackgroundJobAborted(ctx.signal);
      const value = step.value;
      const isText = typeof value === "string";
      const chunk = isText ? Buffer.from(value, "utf8") : Buffer.from(value);
      totalBytes += chunk.length;
      if (totalBytes > MODULE_STREAM_EXPORT_MAX_BYTES) {
        throw new CsvExportLimitError(
          `${formatInfo.label} export exceeds the maximum of ${MODULE_STREAM_EXPORT_MAX_BYTES} bytes`,
        );
      }
      hash.update(chunk);
      if (inlineChunks) {
        if (!isText) {
          inlineChunks = null;
        } else {
          inlineBytes += chunk.length;
          if (inlineBytes <= INLINE_ARTIFACT_MAX_BYTES) inlineChunks.push(value);
          else inlineChunks = null;
        }
      } else if (inlineBinary) {
        inlineBytes += chunk.length;
        if (inlineBytes <= INLINE_ARTIFACT_MAX_BYTES) inlineBinary.push(chunk);
        else inlineBinary = null;
      }
      if (!passThrough.write(chunk)) {
        // Apply backpressure so the in-memory buffer stays bounded to a few chunks.
        await new Promise<void>((resolve) => passThrough.once("drain", () => resolve()));
      }
      step = await generator.next();
    }
    throwIfBackgroundJobAborted(ctx.signal);
    const meta = step.value; // { count, filename }
    if (meta && meta.count > MODULE_STREAM_EXPORT_MAX_ROWS) {
      throw new CsvExportLimitError(
        `${formatInfo.label} export exceeds the maximum of ${MODULE_STREAM_EXPORT_MAX_ROWS} rows`,
      );
    }
    passThrough.end();
    const result = await uploadPromise;
    const artifactFilename = meta?.filename || fallbackFilename;

    if (inlineChunks || inlineBinary) {
      if (inlineChunks) {
        await saveExportArtifact(
          ctx.userId,
          ctx.jobId,
          inlineChunks.join(""),
          artifactFilename,
          formatInfo.contentType,
        );
      } else {
        // The checksum header describes the decoded bytes the user downloads.
        await saveExportArtifact(
          ctx.userId,
          ctx.jobId,
          Buffer.concat(inlineBinary ?? []).toString("base64"),
          artifactFilename,
          formatInfo.contentType,
          { encoding: "base64", sha256: hash.digest("hex") },
        );
      }
      // The inline copy is authoritative; the blob is no longer referenced.
      await deleteStorageObject(result.key, result.storageType).catch(() => undefined);
      await progressChain;
      return { filename: artifactFilename, count: meta?.count ?? 0 };
    }

    await saveStreamedExportArtifact(ctx.userId, ctx.jobId, {
      key: result.key,
      storageType: result.storageType,
      filename: artifactFilename,
      contentType: formatInfo.contentType,
      sha256: hash.digest("hex"),
    });
    await progressChain;

    return { filename: artifactFilename, count: meta?.count ?? 0 };
  } catch (error) {
    // Ensure the stream and upload settle so no handle leaks on error (mirrors
    // streamTableToExcel). Without this, a generator error leaves the
    // passThrough open and the uploadPromise pending forever.
    passThrough.destroy(error instanceof Error ? error : new Error(String(error)));
    const uploadedAfterError = await uploadPromise.catch(() => undefined);
    if (uploadedAfterError) {
      await deleteStorageObject(uploadedAfterError.key, uploadedAfterError.storageType).catch(
        () => undefined,
      );
    }
    throw error;
  }
}
