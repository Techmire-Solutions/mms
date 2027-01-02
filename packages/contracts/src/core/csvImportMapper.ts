/**
 * @file csvImportMapper.ts
 * @description Pure CSV grid to typed entity mapping utility.
 */

export interface CsvImportFieldMapping<T = Record<string, unknown>> {
  key: (keyof T & string) | string;
  header: string;
  aliases?: string[];
  required?: boolean;
  transform?: (raw: string) => unknown;
}

export interface CsvImportMapResult<T> {
  rows: T[];
  missingHeaders: string[];
  rowErrors: Array<{ row: number; error: string }>;
  /** Structural header failures (for example duplicate normalized headers). */
  headerErrors: string[];
  /** Headers that do not match any manifest label, key, or alias. */
  unexpectedHeaders: string[];
  /** 1-based source-file row numbers parallel to `rows`. */
  rowNumbers: number[];
  /**
   * Keys whose column is in the file but blank on that row (parallel to `rows`). Blank cells
   * are left off the row object, so this is how a consumer tells "emptied" from "not in file".
   */
  blankKeys?: string[][];
}

/**
 * Header of the reason column that failed-rows downloads append. Re-importing a fixed failed-rows
 * file is expected, so the mapper accepts this column silently instead of listing it as unknown.
 */
export const IMPORT_ERROR_COLUMN_HEADER = "Import Error";

/**
 * Header of the note column the import review download appends (why a row was not new: saved
 * match, changes, duplicate or error). Accepted silently on re-import, like the error column.
 */
export const IMPORT_NOTE_COLUMN_HEADER = "Import Note";

export interface CsvImportMapOptions {
  /**
   * Resolves a header no mapping claims. A string keeps the column: its non-empty cells are
   * copied onto the row under that key (a mapping that owns the key always wins). `null`
   * accepts the column silently without copying it. `undefined` reports it as unexpected.
   */
  resolveExtraHeader?: (rawHeader: string) => string | null | undefined;
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\s_-]+/g, "");
}

function emptyResult<T>(
  missingHeaders: string[] = [],
  headerErrors: string[] = [],
  unexpectedHeaders: string[] = [],
): CsvImportMapResult<T> {
  return {
    rows: [],
    missingHeaders,
    rowErrors: [],
    headerErrors,
    unexpectedHeaders,
    rowNumbers: [],
    blankKeys: [],
  };
}

/**
 * Maps a 2D string grid (from parseCsvRows) into typed objects based on field descriptors.
 *
 * Source row numbers include the header row (row 1), so row 2 is the first data row.
 * Duplicate headers are hard errors; unknown headers are reported but ignored. A data
 * row with non-empty cells beyond the last non-empty header is rejected rather than
 * silently truncated.
 */
export function mapCsvGridToObjects<T = Record<string, unknown>>(
  grid: string[][],
  mappings: CsvImportFieldMapping<T>[],
  options: CsvImportMapOptions = {},
): CsvImportMapResult<T> {
  if (!grid || grid.length < 2) {
    return emptyResult<T>();
  }

  const headerRow = grid[0];
  const headerColIndex = new Map<string, number>();
  const rawHeaderByKey = new Map<string, string>();
  const headerErrors: string[] = [];
  let headerWidth = 0;

  for (let c = 0; c < headerRow.length; c++) {
    const rawHeader = headerRow[c] ?? "";
    if (rawHeader.trim()) headerWidth = c + 1;
    if (!rawHeader.trim()) continue;
    const normalized = normalizeHeader(rawHeader);
    if (!normalized) continue;
    if (headerColIndex.has(normalized)) {
      headerErrors.push(
        `Duplicate header "${rawHeader.trim()}" (already defined as "${rawHeaderByKey.get(normalized) ?? ""}")`,
      );
      continue;
    }
    headerColIndex.set(normalized, c);
    rawHeaderByKey.set(normalized, rawHeader.trim());
  }

  const knownHeaders = new Set<string>([
    normalizeHeader(IMPORT_ERROR_COLUMN_HEADER),
    normalizeHeader(IMPORT_NOTE_COLUMN_HEADER),
  ]);
  for (const mapping of mappings) {
    knownHeaders.add(normalizeHeader(mapping.header));
    for (const alias of mapping.aliases ?? []) knownHeaders.add(normalizeHeader(alias));
  }

  const mappedKeys = new Set<string>(mappings.map((mapping) => mapping.key));
  const unexpectedHeaderSet = new Set<string>();
  const extraColumns: Array<{ key: string; col: number }> = [];
  for (let c = 0; c < headerRow.length; c++) {
    const rawHeader = headerRow[c] ?? "";
    if (!rawHeader.trim()) continue;
    const normalized = normalizeHeader(rawHeader);
    if (knownHeaders.has(normalized)) continue;
    const extraKey = options.resolveExtraHeader?.(rawHeader.trim());
    if (extraKey === undefined) {
      unexpectedHeaderSet.add(rawHeader.trim());
    } else if (extraKey !== null && !mappedKeys.has(extraKey)) {
      // Duplicate headers were already rejected, so each column is copied once.
      if (headerColIndex.get(normalized) === c) extraColumns.push({ key: extraKey, col: c });
    }
  }
  const unexpectedHeaders = Array.from(unexpectedHeaderSet);

  const missingHeaders: string[] = [];
  const fieldToCol = new Map<CsvImportFieldMapping<T>, number>();

  for (const mapping of mappings) {
    let colIdx: number | undefined = headerColIndex.get(normalizeHeader(mapping.header));

    if (colIdx === undefined && mapping.aliases) {
      for (const alias of mapping.aliases) {
        colIdx = headerColIndex.get(normalizeHeader(alias));
        if (colIdx !== undefined) break;
      }
    }

    if (colIdx !== undefined) {
      fieldToCol.set(mapping, colIdx);
    } else if (mapping.required) {
      missingHeaders.push(mapping.header);
    }
  }

  if (headerErrors.length > 0 || missingHeaders.length > 0) {
    return emptyResult<T>(missingHeaders, headerErrors, unexpectedHeaders);
  }

  const rows: T[] = [];
  const rowNumbers: number[] = [];
  const blankKeys: string[][] = [];
  const rowErrors: Array<{ row: number; error: string }> = [];

  for (let r = 1; r < grid.length; r++) {
    const line = grid[r];
    const sourceRowNumber = r + 1;

    // Skip entirely empty row.
    if (line.every((cell) => cell.trim().length === 0)) {
      continue;
    }

    // Extra non-empty cells beyond the header are a structural error, not a silent truncation.
    let hasExtraCells = false;
    for (let c = headerWidth; c < line.length; c++) {
      if ((line[c] ?? "").trim().length > 0) {
        hasExtraCells = true;
        break;
      }
    }
    if (hasExtraCells) {
      rowErrors.push({
        row: sourceRowNumber,
        error: "Row contains data cells beyond the header columns",
      });
      continue;
    }

    const rowObj: Record<string, unknown> = {};
    const rowBlankKeys: string[] = [];
    let hasError = false;

    for (const [mapping, colIdx] of fieldToCol.entries()) {
      const rawVal = (line[colIdx] ?? "").trim();

      if (mapping.required && rawVal.length === 0) {
        rowErrors.push({
          row: sourceRowNumber,
          error: `Missing required field: ${mapping.header}`,
        });
        hasError = true;
        break;
      }

      if (rawVal.length === 0) rowBlankKeys.push(mapping.key);
      if (rawVal.length > 0) {
        if (mapping.transform) {
          try {
            rowObj[mapping.key] = mapping.transform(rawVal);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            rowErrors.push({
              row: sourceRowNumber,
              error: `Invalid ${mapping.header}: ${msg}`,
            });
            hasError = true;
            break;
          }
        } else {
          rowObj[mapping.key] = rawVal;
        }
      }
    }

    if (!hasError) {
      for (const extra of extraColumns) {
        const rawVal = (line[extra.col] ?? "").trim();
        if (rawVal.length > 0 && !(extra.key in rowObj)) rowObj[extra.key] = rawVal;
        else if (rawVal.length === 0) rowBlankKeys.push(extra.key);
      }
      rows.push(rowObj as T);
      rowNumbers.push(sourceRowNumber);
      blankKeys.push(rowBlankKeys);
    }
  }

  return {
    rows,
    missingHeaders: [],
    rowErrors,
    headerErrors: [],
    unexpectedHeaders,
    rowNumbers,
    blankKeys,
  };
}
