/**
 * @file importPipelineRunner.ts
 * @description Orchestrates the full import pipeline:
 *   parse (pre-validated rows) → Zod validate → sanitize → optional transform → batch-persist.
 *
 * Modules pass their `ImportSpec<TRow>` and a `persist` callback; this
 * function handles progress reporting, chunking, and error collection.
 */
import type { ImportSpec, ImportResult, ImportRowError } from "../core/importTypes.js";
import { validateImportRows } from "./validateImportRows.js";
import type { ImportExistingPolicy } from "../core/importDuplicatePolicy.js";

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

/**
 * Runtime context supplied by the background-job runner or inline caller.
 * Mirrors the context provided by `registerModuleCsvImportJobRunner`.
 */
export interface ImportPipelineContext {
  tenant: string;
  userId: string;
  jobId: string;
  viewerRole: string;
  /** Worker shutdown/deadline signal; the pipeline stops between rows and chunks. */
  signal?: AbortSignal;
  /**
   * 0-based raw-row position of this chunk. Prefer `rowNumbers` for user-facing
   * error numbering; this field is retained for compatibility.
   */
  offset?: number;
  /** Total raw rows in the import (including rows that fail validation). */
  total?: number;
  /**
   * Source-file row offset added to every data-row number (for example `1`
   * when the CSV/XLSX has a header row). The browser sets this; programmatic
   * callers default to `0`.
   */
  rowNumberOffset?: number;
  /**
   * Source row numbers for the rows passed to this `persist` call, parallel to
   * `rows`. Populated by the pipeline so module error reports stay aligned with
   * the original file even when validation or transform removed earlier rows.
   */
  rowNumbers?: number[];
  /** What to do with rows that match a saved record; modules without matching ignore it. */
  existingPolicy?: ImportExistingPolicy;
  updateProgress(current: number, total: number): Promise<void>;
}

// ---------------------------------------------------------------------------
// Batch-persist callback type
// ---------------------------------------------------------------------------

/**
 * Module-supplied persistence function.
 *
 * Receives a chunk of validated + transformed rows, persists them, and
 * returns how many succeeded. Row-level errors within a persist call are
 * also surfaced here (e.g., unique-constraint violations per row).
 */
export type ImportBatchFn<TRow> = (
  rows: TRow[],
  ctx: ImportPipelineContext,
) => Promise<{
  imported: number;
  errors?: ImportRowError[];
  /** Rows saved as new records (optional; reported together with `updated`). */
  added?: number;
  /** Rows written onto an existing record. */
  updated?: number;
}>;

// ---------------------------------------------------------------------------
// Pipeline runner
// ---------------------------------------------------------------------------

/**
 * Generic import pipeline:
 *
 * 1. **Validate** — each raw chunk is sanitised, then Zod parsed per row.
 *    Per-row failures are collected, not thrown.
 * 2. **Transform** — optional `spec.transform` applied post-Zod. Throwing
 *    inside `transform` rejects the row and records an error against the source
 *    row number.
 * 3. **Batch-persist** — valid transformed rows are handed to `persist` with
 *    their source row numbers. Progress is reported after each chunk.
 *
 * @returns `ImportResult` with total/imported/failed counts and error list.
 */
export async function runImportPipeline<TRow>(
  rawRows: unknown[],
  spec: ImportSpec<TRow>,
  persist: ImportBatchFn<TRow>,
  ctx: ImportPipelineContext,
): Promise<ImportResult> {
  const total = rawRows.length;
  const allErrors: ImportRowError[] = [];
  const maxBatch = spec.maxBatch ?? 500;
  const rowNumberOffset = ctx.rowNumberOffset ?? 0;

  const throwIfAborted = () => {
    if (!ctx.signal?.aborted) return;
    const error = new Error("Background job aborted");
    error.name = "AbortError";
    throw error;
  };

  throwIfAborted();
  await ctx.updateProgress(0, Math.max(total, 1));

  let imported = 0;
  // Added/updated split; null once any persist call does not report it.
  let added: number | null = 0;
  let updated: number | null = 0;

  for (let rawOffset = 0; rawOffset < total; rawOffset += maxBatch) {
    throwIfAborted();
    const rawChunk = rawRows.slice(rawOffset, rawOffset + maxBatch);

    // Step 1 — validate only this chunk; row numbers are relative to the chunk.
    const {
      valid,
      rowNumbers: validRows,
      errors: validationErrors,
    } = validateImportRows(rawChunk, spec.rowSchema);
    for (const error of validationErrors) {
      allErrors.push({
        row: rawOffset + error.row + rowNumberOffset,
        reason: error.reason,
      });
    }

    // Step 2 — transform valid rows while preserving their source numbering.
    const transformed: TRow[] = [];
    const transformedRowNumbers: number[] = [];
    for (let i = 0; i < valid.length; i++) {
      throwIfAborted();
      const sourceRowNumber = rawOffset + validRows[i] + rowNumberOffset;
      try {
        transformed.push(
          spec.transform ? await spec.transform(valid[i], sourceRowNumber) : valid[i],
        );
        transformedRowNumbers.push(sourceRowNumber);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        allErrors.push({ row: sourceRowNumber, reason });
      }
    }

    // Step 3 — persist this chunk with its exact source-row mapping.
    if (transformed.length > 0) {
      throwIfAborted();
      const result = await persist(transformed, {
        ...ctx,
        offset: rawOffset,
        total,
        rowNumberOffset,
        rowNumbers: transformedRowNumbers,
      });
      throwIfAborted();
      imported += result.imported;
      added = added !== null && typeof result.added === "number" ? added + result.added : null;
      updated =
        updated !== null && typeof result.updated === "number" ? updated + result.updated : null;
      if (result.errors) allErrors.push(...result.errors);
    }

    await ctx.updateProgress(imported, Math.max(total, 1));
  }

  const failed = total - imported;
  return {
    total,
    imported,
    failed,
    errors: allErrors.length > 0 ? allErrors : undefined,
    ...(added !== null && updated !== null && imported > 0 ? { added, updated } : {}),
  };
}
