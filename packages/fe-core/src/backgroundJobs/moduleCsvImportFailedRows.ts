import {
  IMPORT_ERROR_COLUMN_HEADER,
  buildCsvContent,
  type CsvImportFieldMapping,
  type ModuleTransferSchema,
} from "@mms/contracts";
import { FILE_SOURCE_ROW_OFFSET, stringifyFailedCell } from "./moduleCsvImportFileParser";

/**
 * Builds the failed-rows CSV download for a partially successful import.
 *
 * Each row keeps its original cells plus an "Import Error" column with the reason it failed, so
 * the user can fix the row and import the same file again (the mapper ignores that column).
 */
export function buildFailedRowsCsv<TRow>(options: {
  errors: Array<{ row: number; reason: string }>;
  mappings: CsvImportFieldMapping<TRow>[];
  schema?: ModuleTransferSchema<TRow>;
  moduleId: string;
  parsedRows: TRow[];
  parsedRowNumbers: number[];
}): { csvContent: string; filename: string } | null {
  const { errors, mappings, schema, moduleId, parsedRows, parsedRowNumbers } = options;
  const fieldKeys = mappings.map((mapping) => mapping.key as string);
  const headers = [...mappings.map((mapping) => mapping.header), IMPORT_ERROR_COLUMN_HEADER];
  const reasonsByRow = new Map<number, string[]>();
  for (const issue of errors) {
    const reasons = reasonsByRow.get(issue.row) ?? [];
    if (!reasons.includes(issue.reason)) reasons.push(issue.reason);
    reasonsByRow.set(issue.row, reasons);
  }
  const csvRows: string[][] = [];
  parsedRows.forEach((row, index) => {
    const sourceRow = parsedRowNumbers[index] ?? index + 1 + FILE_SOURCE_ROW_OFFSET;
    const reasons = reasonsByRow.get(sourceRow);
    if (!reasons) return;
    csvRows.push([
      ...fieldKeys.map((key) => stringifyFailedCell((row as Record<string, unknown>)[key])),
      `Row ${sourceRow}: ${reasons.join(" | ")}`,
    ]);
  });
  if (csvRows.length === 0) return null;

  const rawFilename = schema?.defaultFilename ?? `${moduleId}_import_template.csv`;
  const failedFilename = rawFilename.replace(/(\.[^.]+)$/, "_failed_rows$1");
  return {
    csvContent: buildCsvContent([headers, ...csvRows]),
    filename: failedFilename === rawFilename ? `${rawFilename}_failed_rows` : failedFilename,
  };
}
