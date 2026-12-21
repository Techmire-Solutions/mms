import { registerBackgroundJobRunner } from "./jobRunnerRegistry.js";
import type { ImportExistingPolicy } from "@mms/contracts";
import { throwIfBackgroundJobAborted } from "./backgroundJobAbort.js";

export type ModuleCsvImportJobPayload<TRow = unknown> = {
  rows: TRow[];
  label?: string;
  viewerRole: string;
  language?: string;
  /** Header/preamble row offset for source-file numbering; the browser sends 1 for a header. */
  sourceRowOffset?: number;
  /**
   * Exact source rows for server-parsed files. When present, the runner reports returned
   * row errors against these numbers instead of sequential compact positions.
   */
  rowNumbers?: number[];
  /** Duplicate rows filtered by the route (skip policy); kept in the final job errors. */
  preErrors?: Array<{ row: number; reason: string; kind?: "duplicate" }>;
  /** Submitted rows before duplicate filtering; keeps final progress/total aligned with the file. */
  originalTotal?: number;
  /** Rows matching a saved record: skip or update (applied by the module's persist step). */
  existingPolicy?: ImportExistingPolicy;
};

export type RegisterModuleCsvImportJobRunnerOptions<TRow = unknown> = {
  moduleId: string;
  entityNounPlural: string;
  importBatch: (
    rows: TRow[],
    ctx: {
      tenant: string;
      userId: string;
      jobId: string;
      viewerRole: string;
      signal?: AbortSignal;
      sourceRowOffset: number;
      existingPolicy?: ImportExistingPolicy;
      updateProgress: (current: number, total: number) => Promise<void>;
    },
  ) => Promise<{
    imported: number;
    failed?: number;
    total?: number;
    errors?: Array<{ row: number; reason: string; kind?: "duplicate" }>;
    added?: number;
    updated?: number;
  }>;
};

/**
 * Module runners number errors as `sourceRowOffset + index + 1`. Undo the offset to find the
 * submitted index, then report the exact source row. Ignoring the offset shifted every browser
 * import error (offset 1 for the header) onto the next row of the sheet.
 */
function remapImportErrors<T extends { row: number }>(
  errors: T[] | undefined,
  rowCount: number,
  rowNumbers: number[] | undefined,
  sourceRowOffset: number,
): T[] | undefined {
  if (!errors || !rowNumbers || rowNumbers.length !== rowCount) return errors;
  return errors.map((error) => {
    const sourceRow = rowNumbers[error.row - sourceRowOffset - 1];
    return sourceRow === undefined ? error : { ...error, row: sourceRow };
  });
}

/**
 * Register `${moduleId}:import` background job runner.
 */
export function registerModuleCsvImportJobRunner<TRow = unknown>(
  options: RegisterModuleCsvImportJobRunnerOptions<TRow>,
): void {
  registerBackgroundJobRunner(`${options.moduleId}:import`, async (payload, ctx) => {
    const importPayload = payload as ModuleCsvImportJobPayload<TRow>;
    const rows = Array.isArray(importPayload.rows) ? importPayload.rows : [];
    const rowNumbers = Array.isArray(importPayload.rowNumbers)
      ? importPayload.rowNumbers
      : undefined;
    if (rowNumbers && rowNumbers.length !== rows.length) {
      throw new Error("Import rowNumbers must align with rows");
    }
    const preErrors = Array.isArray(importPayload.preErrors) ? importPayload.preErrors : [];
    const total = Math.max(importPayload.originalTotal ?? rows.length, rows.length);
    const noun = options.entityNounPlural;

    throwIfBackgroundJobAborted(ctx.signal);
    await ctx.updateProgress(0, Math.max(total, 1));
    throwIfBackgroundJobAborted(ctx.signal);

    if (rows.length === 0) {
      const label = importPayload.label?.trim() || `Imported 0 of ${total} ${noun}`;
      await ctx.complete({
        label,
        progress: { current: 0, total: Math.max(total, 1) },
        ...(preErrors.length > 0 ? { errors: preErrors.slice(0, 500) } : {}),
      });
      return;
    }

    const result = await options.importBatch(rows, {
      tenant: ctx.tenant,
      userId: ctx.userId,
      jobId: ctx.jobId,
      // Re-scope to the current role (resolved at execution); the enqueue snapshot is stale.
      viewerRole: ctx.viewerRole ?? importPayload.viewerRole,
      signal: ctx.signal,
      sourceRowOffset: importPayload.sourceRowOffset ?? 0,
      ...(importPayload.existingPolicy ? { existingPolicy: importPayload.existingPolicy } : {}),
      // Duplicate rows were removed before this call; keep reported totals aligned to the file.
      updateProgress: (current, tot) =>
        ctx.updateProgress(current, importPayload.originalTotal ?? tot),
    });

    throwIfBackgroundJobAborted(ctx.signal);
    const finalTotal = importPayload.originalTotal ?? result.total ?? total;
    const importedCount = result.imported;
    const label =
      importPayload.label?.trim() || `Imported ${importedCount} of ${finalTotal} ${noun}`;
    const remapped = remapImportErrors(
      result.errors,
      rows.length,
      rowNumbers,
      importPayload.sourceRowOffset ?? 0,
    );
    const errors = [...preErrors, ...(remapped ?? [])];

    await ctx.complete({
      label,
      progress: {
        current: importedCount,
        total: Math.max(finalTotal, 1),
      },
      ...(typeof result.added === "number" && typeof result.updated === "number"
        ? { addedCount: result.added, updatedCount: result.updated }
        : {}),
      ...(errors.length > 0
        ? { errors: [...errors].sort((a, b) => a.row - b.row).slice(0, 500) }
        : {}),
    });
  });
}
