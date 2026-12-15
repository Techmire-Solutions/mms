import { canonicalizeJson } from "../../core/rfc8785CanonicalJson.js";
import type { ImportDuplicatePolicy } from "../core/importDuplicatePolicy.js";

/** A duplicate row and the earlier row that established the key. */
export interface ImportDuplicateIssue {
  /** 1-based source row of the duplicated occurrence. */
  row: number;
  /** 1-based source row of the first occurrence. */
  firstRow: number;
  /** Canonical server-side message; the client owns presentation. */
  reason: string;
}

export interface ResolvedImportRows<TRow> {
  rows: TRow[];
  /** Source row numbers parallel to `rows`; computed from the offset when not supplied. */
  rowNumbers: number[];
  duplicates: ImportDuplicateIssue[];
  originalTotal: number;
}

/**
 * Resolve duplicate rows in one import request.
 *
 * The duplicate identity is the module-declared `duplicateKey` when supplied, otherwise the
 * canonical (RFC 8785) rendering of the validated row, so exact repeated rows are still caught
 * across key-order differences. Rows whose configured key is null/empty are never treated as
 * duplicates. `allow` is a no-op; `skip` keeps the first row and reports later ones; `reject`
 * reports every later occurrence so the caller can refuse the entire request.
 */
export function applyImportDuplicatePolicy<TRow>(options: {
  rows: TRow[];
  rowNumbers?: readonly number[];
  sourceRowOffset?: number;
  policy: ImportDuplicatePolicy;
  duplicateKey?: (row: TRow) => string | null | undefined;
}): ResolvedImportRows<TRow> {
  const { rows, rowNumbers, sourceRowOffset = 0, policy, duplicateKey } = options;
  if (rowNumbers && rowNumbers.length !== rows.length) {
    throw new Error("Import rowNumbers must align with rows");
  }
  const sourceRowAt = (index: number): number => rowNumbers?.[index] ?? sourceRowOffset + index + 1;

  if (policy === "allow") {
    return {
      rows: [...rows],
      rowNumbers: rows.map((_, index) => sourceRowAt(index)),
      duplicates: [],
      originalTotal: rows.length,
    };
  }

  const seen = new Map<string, number>();
  const keptRows: TRow[] = [];
  const keptRowNumbers: number[] = [];
  const duplicates: ImportDuplicateIssue[] = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const sourceRow = sourceRowAt(index);
    const explicitKey = duplicateKey ? duplicateKey(row) : canonicalizeJson(row);
    const key =
      explicitKey === null || explicitKey === undefined || explicitKey === "" ? null : explicitKey;
    if (key !== null) {
      const firstRow = seen.get(key);
      if (firstRow !== undefined) {
        duplicates.push({
          row: sourceRow,
          firstRow,
          reason: `Duplicate row (matches row ${firstRow})`,
        });
        // Both skip and reject remove the later occurrence from the plan. Reject callers do not
        // use the plan: they turn the diagnostics into a 400 before anything is queued.
        continue;
      }
      seen.set(key, sourceRow);
    }
    keptRows.push(row);
    keptRowNumbers.push(sourceRow);
  }

  return {
    rows: keptRows,
    rowNumbers: keptRowNumbers,
    duplicates,
    originalTotal: rows.length,
  };
}
