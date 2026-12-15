import ExcelJS from "exceljs";
import {
  CSV_PARSER_MAX_COLUMNS,
  CSV_PARSER_MAX_FIELD_LENGTH,
  decodeCsvBuffer,
  ensureAppLanguagePack,
  localizeImportMappings,
  mapCsvGridToObjects,
  parseCsvRowsDetailed,
  type ModuleTransferSchema,
} from "@mms/contracts";

export interface ImportFileRowError {
  row: number;
  error: string;
}

export interface ImportFileDiagnostics {
  rowErrors: ImportFileRowError[];
  unexpectedHeaders: string[];
  warnings: string[];
}

export interface ImportFileSuccess extends ImportFileDiagnostics {
  rows: Record<string, unknown>[];
  rowNumbers: number[];
}

export type ImportFileParseResult =
  | { ok: true; data: ImportFileSuccess }
  | {
      ok: false;
      message: string;
      errors: ImportFileRowError[];
      missingHeaders?: string[];
      headerErrors?: string[];
      unexpectedHeaders?: string[];
      warnings?: string[];
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Formats a zero-based column index as an Excel column letter (0 → A, 26 → AA). */
function columnLetter(index: number): string {
  let n = index + 1;
  let result = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function formatExcelValue(value: unknown): string | undefined {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  }
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (!isRecord(value)) return undefined;

  if (Array.isArray(value.richText)) {
    return value.richText
      .map((run) => (isRecord(run) && typeof run.text === "string" ? run.text : ""))
      .join("");
  }
  if (typeof value.error === "string") return value.error;
  if (typeof value.text === "string") return value.text;
  if ("result" in value) return formatExcelValue(value.result);
  return undefined;
}

/** Converts one ExcelJS cell to the string grid consumed by the transfer mapper. */
function excelCellToGridValue(
  cell: ExcelJS.Cell,
  address: string,
): { value: string; formulaError?: string } {
  const raw: unknown = cell.value;
  if (isRecord(raw) && ("formula" in raw || "sharedFormula" in raw)) {
    const result = "result" in raw ? raw.result : undefined;
    if (result === undefined || result === null || result === "") {
      return {
        value: "",
        formulaError: `Formula in cell ${address} has no cached result; recalculate and save the workbook.`,
      };
    }
    return { value: formatExcelValue(result) ?? cell.text ?? "" };
  }
  return { value: formatExcelValue(raw) ?? cell.text ?? "" };
}

function fail(
  message: string,
  errors: ImportFileRowError[],
  extra?: Partial<Omit<Extract<ImportFileParseResult, { ok: false }>, "ok" | "message" | "errors">>,
): ImportFileParseResult {
  return { ok: false, message, errors, ...extra };
}

/**
 * Server-side CSV/XLSX ingestion: decode, validate the structural limits, localize the
 * transfer headers for the active UI language, and map read rows to the module's shape.
 * Header/mapping row diagnostics are returned so the caller can import valid rows and report
 * the rest without silently dropping data.
 */
export async function parseModuleCsvImportFile(options: {
  buffer: Uint8Array | ArrayBuffer;
  filename: string;
  schema: ModuleTransferSchema<Record<string, unknown>>;
  language: string;
  maxRows: number;
}): Promise<ImportFileParseResult> {
  const { buffer, filename, schema, language, maxRows } = options;
  const lowerName = filename.toLowerCase();
  const isCsv = lowerName.endsWith(".csv");
  const isXlsx = lowerName.endsWith(".xlsx");
  if (!isCsv && !isXlsx) {
    return fail("Unsupported file type. Upload a .csv or .xlsx file.", []);
  }

  await ensureAppLanguagePack(language);
  let grid: string[][];
  const warnings: string[] = [];

  if (isCsv) {
    const decoded = decodeCsvBuffer(buffer);
    if (!decoded.ok) {
      return fail(
        "The file encoding is not valid UTF-8 or UTF-16. Save it as UTF-8 and retry.",
        [],
      );
    }
    const parsed = parseCsvRowsDetailed(decoded.text, {
      maxRows: maxRows + 1,
      maxColumns: CSV_PARSER_MAX_COLUMNS,
      maxFieldLength: CSV_PARSER_MAX_FIELD_LENGTH,
    });
    if (parsed.errors.length > 0) {
      return fail(
        "The CSV file could not be parsed.",
        parsed.errors.map((issue) => ({ row: issue.row, error: issue.message })),
      );
    }
    grid = parsed.rows;
  } else {
    const workbook = new ExcelJS.Workbook();
    try {
      const loadBuffer =
        buffer instanceof ArrayBuffer ? Buffer.from(new Uint8Array(buffer)) : Buffer.from(buffer);
      await workbook.xlsx.load(loadBuffer as never);
    } catch {
      return fail("The workbook could not be read. Upload a valid .xlsx file.", []);
    }
    const worksheet = workbook.worksheets[0];
    if (!worksheet) return fail("The workbook has no worksheets.", []);
    if (workbook.worksheets.length > 1) {
      warnings.push(
        `The workbook has ${workbook.worksheets.length - 1} additional sheet(s); only the first sheet was imported.`,
      );
    }
    if (worksheet.rowCount > maxRows + 1) {
      return fail(`The file exceeds the maximum of ${maxRows} data rows.`, [], { warnings });
    }
    if (worksheet.columnCount > CSV_PARSER_MAX_COLUMNS) {
      return fail(`The sheet exceeds the maximum of ${CSV_PARSER_MAX_COLUMNS} columns.`, [], {
        warnings,
      });
    }
    const formulaErrors: ImportFileRowError[] = [];
    grid = [];
    for (let row = 1; row <= worksheet.rowCount; row += 1) {
      const cells: string[] = [];
      for (let col = 1; col <= worksheet.columnCount; col += 1) {
        const converted = excelCellToGridValue(
          worksheet.getRow(row).getCell(col),
          `${columnLetter(col - 1)}${row}`,
        );
        if (converted.formulaError) formulaErrors.push({ row, error: converted.formulaError });
        cells.push(converted.value);
      }
      grid.push(cells);
    }
    if (formulaErrors.length > 0) {
      return fail(
        "The workbook contains formulas without cached results. Recalculate and save it, then retry.",
        formulaErrors.slice(0, 500),
        { warnings },
      );
    }
  }

  const mappings = localizeImportMappings(schema.importMappings, language);
  const mapped = mapCsvGridToObjects(grid, mappings);
  if (mapped.missingHeaders.length > 0 || mapped.headerErrors.length > 0) {
    return fail("The file header is missing required columns or has duplicate headers.", [], {
      missingHeaders: mapped.missingHeaders,
      headerErrors: mapped.headerErrors,
      unexpectedHeaders: mapped.unexpectedHeaders,
      warnings,
    });
  }
  if (mapped.rows.length > maxRows) {
    return fail(`The file exceeds the maximum of ${maxRows} data rows.`, [], { warnings });
  }

  return {
    ok: true,
    data: {
      rows: mapped.rows,
      rowNumbers: mapped.rowNumbers,
      rowErrors: mapped.rowErrors,
      unexpectedHeaders: mapped.unexpectedHeaders,
      warnings,
    },
  };
}
