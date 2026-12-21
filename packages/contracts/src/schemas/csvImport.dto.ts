import { z } from "zod";
import {
  importDuplicatePolicySchema,
  importExistingPolicySchema,
  type ImportDuplicatePolicy,
  type ImportExistingMatch,
  type ImportExistingPolicy,
  type ImportIssueKind,
} from "../dataTransfer/core/importDuplicatePolicy.js";
import { deepSanitizeStrings } from "./sanitize.js";

export const CSV_IMPORT_MAX_BATCH_DEFAULT = 500;

/**
 * Header/ preamble rows before the first data row. File imports send 1 for a header;
 * direct API callers omit it and get data-row numbering.
 */
export const sourceRowOffsetSchema = z.number().int().min(0).max(10).optional();

/** 1-based source rows parallel to the submitted rows; enables exact server-side error remap. */
export function sourceRowNumbersSchema(maxBatch = CSV_IMPORT_MAX_BATCH_DEFAULT) {
  return z.array(z.number().int().min(1)).max(maxBatch).optional();
}

const importIdempotencyKeySchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .optional();

/**
 * Shared CSV import enqueue body schema generator.
 * Pass the module's row-level Zod schema.
 */
export function csvImportBodySchema<TRowSchema extends z.ZodTypeAny>(
  rowSchema: TRowSchema,
  maxBatch = CSV_IMPORT_MAX_BATCH_DEFAULT,
) {
  const base = z
    .object({
      rows: z.array(rowSchema).min(1).max(maxBatch),
      label: z.string().min(1).max(200).optional(),
      idempotencyKey: importIdempotencyKeySchema,
      /** Header/ preamble rows before the first data row; the browser sends 1 for a header. */
      sourceRowOffset: sourceRowOffsetSchema,
      rowNumbers: sourceRowNumbersSchema(maxBatch),
      duplicatePolicy: importDuplicatePolicySchema.optional(),
      /** Rows matching a saved record: skip them (default) or update the saved record. */
      existingPolicy: importExistingPolicySchema.optional(),
    })
    .strict();

  return z.preprocess((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return deepSanitizeStrings(raw);
  }, base);
}

export type CsvImportBody<TRow = Record<string, unknown>> = {
  rows: TRow[];
  label?: string;
  idempotencyKey?: string;
  sourceRowOffset?: number;
  rowNumbers?: number[];
  duplicatePolicy?: ImportDuplicatePolicy;
  existingPolicy?: ImportExistingPolicy;
};

/**
 * Read-only preflight body. Rows are intentionally untyped here so the shared preflight route can
 * collect per-row schema errors instead of rejecting the whole batch on the first invalid row.
 */
export function csvImportPreflightBodySchema(maxBatch = CSV_IMPORT_MAX_BATCH_DEFAULT) {
  return z
    .object({
      rows: z.array(z.unknown()).min(1).max(maxBatch),
      sourceRowOffset: sourceRowOffsetSchema,
    })
    .strict();
}

export type CsvImportPreflightBody = {
  rows: unknown[];
  sourceRowOffset?: number;
};

export interface ModuleImportRowError {
  row: number;
  reason: string;
  kind?: ImportIssueKind;
}

/**
 * Read-only import preflight answer. `errors` are rows that will fail; `existingMatches` are
 * rows that match a saved record (skipped or updated per the chosen existing-record policy).
 */
export interface ModuleImportPreflightResponse {
  total: number;
  valid: number;
  invalid: number;
  errors: ModuleImportRowError[];
  existingMatches?: ImportExistingMatch[];
}

export interface ModuleImportJobResult {
  total: number;
  imported: number;
  failed: number;
  errors?: ModuleImportRowError[];
}
