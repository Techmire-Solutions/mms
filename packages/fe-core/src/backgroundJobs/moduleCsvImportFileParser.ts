import {
  CSV_PARSER_MAX_COLUMNS,
  CSV_PARSER_MAX_FIELD_LENGTH,
  mapCsvGridToObjects,
  parseCsvRowsDetailed,
  type CsvImportFieldMapping,
  type CsvImportMapResult,
  type ModuleTransferSchema,
} from "@mms/contracts";
import type { TranslationFunction } from "../i18n/types.js";
import { decodeCsvBuffer } from "../lib/csvEncoding.js";
import { toImportTemplateSheetName } from "./moduleImportTemplateDownload.js";
import { setImportRowBlankKeys } from "./importRowBlankKeys.js";

export const FILE_SOURCE_ROW_OFFSET = 1;
export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;

export type ModuleImportRowIssue = { row: number; error: string };

export interface ModuleImportParsedFile<TRow> {
  rows: TRow[];
  rowNumbers: number[];
  missingHeaders: string[];
  headerErrors: string[];
  unexpectedHeaders: string[];
  fileWarnings: string[];
  rowErrors: ModuleImportRowIssue[];
  /** The sheet as read (header first), so a review download can give back the rows as typed. */
  sourceGrid: string[][];
}

export type ModuleImportFileParseResult<TRow> =
  | { ok: true; data: ModuleImportParsedFile<TRow> }
  | { ok: false; fileWarnings?: string[]; rowErrors: ModuleImportRowIssue[] };

async function readCsvFileText(
  file: File,
): Promise<{ ok: true; text: string } | { ok: false; reason: "invalid_encoding" }> {
  if (typeof file.arrayBuffer === "function") {
    const decoded = decodeCsvBuffer(await file.arrayBuffer());
    if (!decoded.ok) return decoded;
    return { ok: true, text: decoded.text };
  }
  // Test doubles and very old File shims that only implement text().
  return { ok: true, text: await file.text() };
}

function normalizeXlsxCell(cell: unknown): string {
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return "";
    // Manifest date validators expect YYYY-MM-DD; date-time values are normalized to their date.
    return cell.toISOString().slice(0, 10);
  }
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "boolean") return cell ? "true" : "false";
  if (typeof cell === "number") return String(cell);
  return String(cell);
}

/** Renders one failed-row cell for the downloadable CSV (arrays joined, objects JSON). */
export function stringifyFailedCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (Array.isArray(value)) {
    return value.map((entry) => stringifyFailedCell(entry)).join("; ");
  }
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return String(value);
  }
}

/**
 * The server receives the client's valid rows array, so its source-row numbering is
 * `submittedIndex + sourceRowOffset`. Mapping errors can remove rows from that array, so
 * translate back through the original mapper row numbers before showing/downloading errors.
 */
export function mapServerRowToSource(
  row: number,
  rowNumbers: number[],
  sourceRowOffset: number,
): number {
  const index = row - sourceRowOffset - 1;
  return index >= 0 && index < rowNumbers.length ? (rowNumbers[index] ?? row) : row;
}

/** Reads a CSV/XLSX file into mapped manifest rows with source-row diagnostics. */
export async function parseModuleCsvImportFile<TRow>(options: {
  file: File;
  schema?: ModuleTransferSchema<TRow>;
  mappings: CsvImportFieldMapping<TRow>[];
  maxRows: number;
  t: TranslationFunction;
}): Promise<ModuleImportFileParseResult<TRow>> {
  const { file, schema, mappings, maxRows, t } = options;
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return { ok: false, rowErrors: [{ row: 0, error: t("module.import.fileTooLarge") }] };
  }

  const warnings: string[] = [];
  const isExcel = /\.(xlsx|xls)$/i.test(file.name);
  let result: CsvImportMapResult<TRow>;
  let sourceGrid: string[][] = [];

  if (isExcel) {
    const buffer = await file.arrayBuffer();
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
    // The downloaded template's Instructions sheet is expected, not an ignored data sheet.
    const instructionSheetNames = new Set(
      [
        "Instructions",
        toImportTemplateSheetName(t("module.import.template.instructionsSheet"), "Instructions"),
      ].map((name) => name.toLowerCase()),
    );
    const extraSheets = workbook.SheetNames.slice(1).filter(
      (name) => !instructionSheetNames.has(name.toLowerCase()),
    ).length;
    if (extraSheets > 0) {
      warnings.push(t("module.import.extraSheets", { count: extraSheets }));
    }
    const firstSheetName = workbook.SheetNames[0];
    const sheet = firstSheetName ? workbook.Sheets[firstSheetName] : undefined;
    const sheetRecord = sheet as Record<string, unknown> | undefined;
    const rangeRef =
      typeof sheetRecord?.["!ref"] === "string" ? (sheetRecord["!ref"] as string) : undefined;
    if (rangeRef) {
      const range = XLSX.utils.decode_range(rangeRef);
      if (range.e.r + 1 > maxRows + 1) {
        return {
          ok: false,
          fileWarnings: warnings,
          rowErrors: [{ row: 0, error: t("module.import.tooManyRows") }],
        };
      }
      if (range.e.c + 1 > CSV_PARSER_MAX_COLUMNS) {
        return {
          ok: false,
          fileWarnings: warnings,
          rowErrors: [
            {
              row: 0,
              error: t("module.import.parserError", {
                reason: `More than ${CSV_PARSER_MAX_COLUMNS} columns`,
              }),
            },
          ],
        };
      }
      const formulaIssues: ModuleImportRowIssue[] = [];
      for (let row = 0; row <= range.e.r; row++) {
        for (let col = 0; col <= range.e.c; col++) {
          const address = XLSX.utils.encode_cell({ r: row, c: col });
          const cell = sheetRecord?.[address] as { f?: unknown; v?: unknown } | undefined;
          if (cell && cell.f && (cell.v === undefined || cell.v === null || cell.v === "")) {
            formulaIssues.push({
              row: row + 1,
              error: t("module.import.formulaUncached", { cell: address }),
            });
          }
        }
      }
      if (formulaIssues.length > 0) {
        return { ok: false, fileWarnings: warnings, rowErrors: formulaIssues };
      }
    }
    const rawGrid = sheet
      ? (XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: "",
          raw: true,
        }) as unknown[][])
      : [];
    const grid: string[][] = rawGrid.map((row) =>
      Array.isArray(row) ? row.map(normalizeXlsxCell) : [],
    );
    sourceGrid = grid;
    result = schema ? schema.mapGrid(grid) : mapCsvGridToObjects<TRow>(grid, mappings);
  } else {
    const read = await readCsvFileText(file);
    if (!read.ok) {
      return { ok: false, rowErrors: [{ row: 0, error: t("module.import.encodingError") }] };
    }
    const parsed = parseCsvRowsDetailed(read.text, {
      maxRows: maxRows + 1,
      maxColumns: CSV_PARSER_MAX_COLUMNS,
      maxFieldLength: CSV_PARSER_MAX_FIELD_LENGTH,
    });
    if (parsed.errors.length > 0) {
      return {
        ok: false,
        rowErrors: parsed.errors.map((issue) => ({
          row: issue.row,
          error: t("module.import.parserError", { reason: issue.message }),
        })),
      };
    }
    sourceGrid = parsed.rows;
    result = schema
      ? schema.mapGrid(parsed.rows)
      : mapCsvGridToObjects<TRow>(parsed.rows, mappings);
  }

  if (result.rows.length > maxRows) {
    return {
      ok: false,
      fileWarnings: warnings,
      rowErrors: [{ row: 0, error: t("module.import.tooManyRows") }],
    };
  }

  result.rows.forEach((row, index) => setImportRowBlankKeys(row, result.blankKeys?.[index]));

  return {
    ok: true,
    data: {
      rows: result.rows,
      rowNumbers: result.rowNumbers,
      sourceGrid,
      missingHeaders: result.missingHeaders,
      headerErrors: result.headerErrors,
      unexpectedHeaders: result.unexpectedHeaders,
      fileWarnings: warnings,
      rowErrors:
        result.rows.length === 0 &&
        !result.missingHeaders.length &&
        !result.headerErrors.length &&
        result.rowErrors.length === 0
          ? [{ row: 0, error: t("module.import.noDataRows") }]
          : result.rowErrors,
    },
  };
}
