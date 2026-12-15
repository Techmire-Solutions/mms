import {
  buildCsvContent,
  type CsvImportFieldMapping,
  type ModuleTransferSchema,
} from "@mms/contracts";
import { FILE_SOURCE_ROW_OFFSET, stringifyFailedCell } from "./moduleCsvImportFileParser";

/** Builds the failed-rows CSV download for a partially successful import. */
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
  const headers = mappings.map((mapping) => mapping.header);
  const failedRowNumbers = new Set(errors.map((issue) => issue.row));
  const failedRows = parsedRows.filter((_, index) =>
    failedRowNumbers.has(parsedRowNumbers[index] ?? index + 1 + FILE_SOURCE_ROW_OFFSET),
  );
  if (failedRows.length === 0) return null;

  const csvRows = failedRows.map((row) =>
    fieldKeys.map((key) => stringifyFailedCell((row as Record<string, unknown>)[key])),
  );
  const rawFilename = schema?.defaultFilename ?? `${moduleId}_import_template.csv`;
  const failedFilename = rawFilename.replace(/(\.[^.]+)$/, "_failed_rows$1");
  return {
    csvContent: buildCsvContent([headers, ...csvRows]),
    filename: failedFilename === rawFilename ? `${rawFilename}_failed_rows` : failedFilename,
  };
}
