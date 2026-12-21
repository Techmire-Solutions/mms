import type { ImportExistingMatch, ModuleImportPreflightResponse } from "@mms/contracts";
import { apiJson } from "@mms/fe-core/api/client";
import { FILE_SOURCE_ROW_OFFSET, mapServerRowToSource } from "./moduleCsvImportFileParser";

/** Builds a module's preflight body for one batch (default: `{ rows, sourceRowOffset }`). */
export type ModuleImportPreflightBody<TRow> = (batch: {
  rows: TRow[];
  rowNumbers: number[];
  sourceRowOffset: number;
}) => unknown;

export interface ModuleImportPreflightResult {
  errors: Array<{ row: number; reason: string }>;
  existingMatches: ImportExistingMatch[];
}

/** Server preflight batches stay inside the shared 500-row request cap. */
const DEFAULT_PREFLIGHT_BATCH = 500;

/**
 * Dry-runs a parsed file against the module's preflight endpoint in request-sized batches and
 * maps every reported row back to its row in the file. Rows are numbered by the file (the body
 * carries exact row numbers, or the offset is undone here for modules that only take an offset).
 */
export async function runModuleImportPreflight<TRow>(options: {
  path: string;
  rows: TRow[];
  rowNumbers: number[];
  buildBody?: ModuleImportPreflightBody<TRow>;
  batchSize?: number;
}): Promise<ModuleImportPreflightResult> {
  const { path, rows, rowNumbers, buildBody } = options;
  const batchSize = options.batchSize ?? DEFAULT_PREFLIGHT_BATCH;
  const result: ModuleImportPreflightResult = { errors: [], existingMatches: [] };
  for (let start = 0; start < rows.length; start += batchSize) {
    const batchRows = rows.slice(start, start + batchSize);
    const batchNumbers = rowNumbers.slice(start, start + batchSize);
    const body = buildBody
      ? buildBody({
          rows: batchRows,
          rowNumbers: batchNumbers,
          sourceRowOffset: FILE_SOURCE_ROW_OFFSET,
        })
      : { rows: batchRows, sourceRowOffset: FILE_SOURCE_ROW_OFFSET };
    const response = await apiJson<Partial<ModuleImportPreflightResponse>>(path, {
      method: "POST",
      body: JSON.stringify(body),
    });
    // Bodies with exact row numbers are answered in file rows; offset-only bodies are not.
    const toFileRow = (row: number): number =>
      buildBody ? row : mapServerRowToSource(row, batchNumbers, FILE_SOURCE_ROW_OFFSET);
    for (const issue of response.errors ?? []) {
      result.errors.push({ row: toFileRow(issue.row), reason: issue.reason });
    }
    for (const match of response.existingMatches ?? []) {
      result.existingMatches.push({ ...match, row: toFileRow(match.row) });
    }
  }
  return result;
}
