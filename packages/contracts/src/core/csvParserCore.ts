/**
 * Pure RFC 4180 compliant CSV parser.
 * Handles quoted fields, embedded commas, CRLF/LF newlines, and escaped double quotes ("").
 */
export function parseCsvRows(csvText: string): string[][] {
  const text = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;
  const len = text.length;

  while (i < len) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      currentField += char;
      i++;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (char === ",") {
      currentRow.push(currentField);
      currentField = "";
      i++;
      continue;
    }

    if (char === "\r" || char === "\n") {
      if (char === "\r" && i + 1 < len && text[i + 1] === "\n") {
        i++;
      }
      currentRow.push(currentField);
      currentField = "";
      if (currentRow.some((field) => field.trim().length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      i++;
      continue;
    }

    currentField += char;
    i++;
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((field) => field.trim().length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

// ---------------------------------------------------------------------------
// Detailed import parser (dialect detection, structural errors, safety limits)
// ---------------------------------------------------------------------------

export type CsvDelimiter = "," | ";" | "\t";

export type CsvParserErrorCode = "unclosed_quote" | "max_rows" | "max_columns" | "max_field_length";

export interface CsvParserIssue {
  /** 1-based logical row (blank rows are skipped when counting file rows). */
  row: number;
  column: number;
  code: CsvParserErrorCode;
  message: string;
}

export interface CsvParseOptions {
  delimiter?: CsvDelimiter;
  /** Maximum total rows including the header (optional; the import hook enforces its own cap). */
  maxRows?: number;
  maxColumns?: number;
  maxFieldLength?: number;
}

export interface CsvParseResult {
  rows: string[][];
  errors: CsvParserIssue[];
  delimiter: CsvDelimiter;
}

export const CSV_PARSER_MAX_COLUMNS = 256;
export const CSV_PARSER_MAX_FIELD_LENGTH = 65_536;

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Detects the delimiter from the first non-empty record. Delimiters inside quoted
 * fields are ignored. Ties prefer comma, then semicolon, then tab.
 */
export function detectCsvDelimiter(csvText: string): CsvDelimiter {
  const text = stripBom(csvText);
  const counts: Record<CsvDelimiter, number> = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  let seenContent = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i++;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }

    if (inQuotes) continue;

    if (char === "\r" || char === "\n") {
      if (seenContent) break;
      continue;
    }

    if (!seenContent) {
      if (/\s/.test(char)) continue;
      seenContent = true;
    }

    if (char === "," || char === ";" || char === "\t") {
      counts[char] += 1;
    }
  }

  const order: CsvDelimiter[] = [",", ";", "\t"];
  let best: CsvDelimiter = ",";
  for (const candidate of order) {
    if (counts[candidate] > counts[best]) best = candidate;
  }
  return counts[best] > 0 ? best : ",";
}

/**
 * RFC 4180-style import parser with per-row structural diagnostics and hard safety
 * limits. Unlike {@link parseCsvRows}, malformed input is reported rather than
 * silently repaired, so the import dialog can block the file before enqueueing.
 */
export function parseCsvRowsDetailed(
  csvText: string,
  options: CsvParseOptions = {},
): CsvParseResult {
  const text = stripBom(csvText);
  const delimiter = options.delimiter ?? detectCsvDelimiter(text);
  const maxColumns = options.maxColumns ?? CSV_PARSER_MAX_COLUMNS;
  const maxFieldLength = options.maxFieldLength ?? CSV_PARSER_MAX_FIELD_LENGTH;
  const maxRows = options.maxRows;

  const rows: string[][] = [];
  const errors: CsvParserIssue[] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;
  let rowNumber = 1;
  let columnNumber = 1;

  const fail = (code: CsvParserErrorCode, message: string) => {
    errors.push({ row: rowNumber, column: columnNumber, code, message });
  };

  const pushField = (): boolean => {
    if (currentRow.length >= maxColumns) {
      fail("max_columns", `Row ${rowNumber} exceeds the maximum of ${maxColumns} columns`);
      return false;
    }
    currentRow.push(currentField);
    currentField = "";
    return true;
  };

  const finishRow = (): boolean => {
    if (currentRow.some((field) => field.trim().length > 0)) {
      if (maxRows !== undefined && rows.length >= maxRows) {
        fail("max_rows", `File exceeds the maximum of ${maxRows} rows`);
        return false;
      }
      rows.push(currentRow);
    }
    currentRow = [];
    rowNumber += 1;
    columnNumber = 1;
    return true;
  };

  while (i < text.length) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      currentField += char;
      if (currentField.length > maxFieldLength) {
        fail(
          "max_field_length",
          `A field exceeds the maximum length of ${maxFieldLength} characters`,
        );
        return { rows: [], errors, delimiter };
      }
      i++;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (char === delimiter) {
      if (!pushField()) return { rows: [], errors, delimiter };
      columnNumber += 1;
      i++;
      continue;
    }

    if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      if (!pushField()) return { rows: [], errors, delimiter };
      if (!finishRow()) return { rows: [], errors, delimiter };
      i++;
      continue;
    }

    currentField += char;
    if (currentField.length > maxFieldLength) {
      fail(
        "max_field_length",
        `A field exceeds the maximum length of ${maxFieldLength} characters`,
      );
      return { rows: [], errors, delimiter };
    }
    i++;
  }

  if (inQuotes) {
    fail("unclosed_quote", "A quoted field was not closed before the end of the file");
    return { rows: [], errors, delimiter };
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    if (!pushField()) return { rows: [], errors, delimiter };
    if (!finishRow()) return { rows: [], errors, delimiter };
  }

  return { rows, errors, delimiter };
}
