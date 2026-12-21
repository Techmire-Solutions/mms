import {
  IMPORT_ERROR_COLUMN_HEADER,
  buildCsvContent,
  type CsvImportFieldMapping,
  type ModuleTransferSchema,
} from "@mms/contracts";
import { triggerFileDownload } from "@mms/fe-core/api/download";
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
  const csvRows: Array<{ row: number; cells: string[] }> = [];
  const emitted = new Set<number>();
  parsedRows.forEach((row, index) => {
    const sourceRow = parsedRowNumbers[index] ?? index + 1 + FILE_SOURCE_ROW_OFFSET;
    const reasons = reasonsByRow.get(sourceRow);
    if (!reasons) return;
    emitted.add(sourceRow);
    csvRows.push({
      row: sourceRow,
      cells: [
        ...fieldKeys.map((key) => stringifyFailedCell((row as Record<string, unknown>)[key])),
        `Row ${sourceRow}: ${reasons.join(" | ")}`,
      ],
    });
  });
  // Rows the file check rejected never became parsed rows: list them with their reason so the
  // report accounts for every row that was not imported.
  for (const [sourceRow, reasons] of reasonsByRow) {
    if (emitted.has(sourceRow) || sourceRow <= 0) continue;
    csvRows.push({
      row: sourceRow,
      cells: [...fieldKeys.map(() => ""), `Row ${sourceRow}: ${reasons.join(" | ")}`],
    });
  }
  if (csvRows.length === 0) return null;
  csvRows.sort((a, b) => a.row - b.row);

  const rawFilename = schema?.defaultFilename ?? `${moduleId}.csv`;
  const failedFilename = rawFilename.replace(/(\.[^.]+)$/, "_failed_rows$1");
  return {
    csvContent: buildCsvContent([headers, ...csvRows.map((entry) => entry.cells)]),
    filename: failedFilename === rawFilename ? `${rawFilename}_failed_rows` : failedFilename,
  };
}

/**
 * Downloads the import error report for either stage: before import it lists the rows the file
 * check and the preflight rejected; after import, every row that failed or was skipped as a
 * duplicate. File-check rows are included in both so the report accounts for every row.
 */
export function downloadImportErrorReport<TRow>(options: {
  completedErrors: Array<{ row: number; reason: string }> | null;
  fileErrors: Array<{ row: number; error: string }>;
  preflightErrors: Array<{ row: number; reason: string }>;
  mappings: CsvImportFieldMapping<TRow>[];
  schema?: ModuleTransferSchema<TRow>;
  moduleId: string;
  parsedRows: TRow[];
  parsedRowNumbers: number[];
}): void {
  const fileIssues = options.fileErrors.map((issue) => ({ row: issue.row, reason: issue.error }));
  const errors = options.completedErrors
    ? [...options.completedErrors, ...fileIssues]
    : [...fileIssues, ...options.preflightErrors];
  if (errors.length === 0) return;
  const payload = buildFailedRowsCsv({ ...options, errors });
  if (!payload) return;
  triggerFileDownload(
    new Blob([payload.csvContent], { type: "text/csv;charset=utf-8;" }),
    payload.filename,
  );
}
