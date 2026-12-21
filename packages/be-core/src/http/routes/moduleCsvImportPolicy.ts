import {
  applyImportDuplicatePolicy,
  type ImportDuplicateIssue,
  type ImportDuplicatePolicy,
} from "@mms/contracts";

export interface ModuleCsvImportPolicyInput<TRow> {
  rows: TRow[];
  rowNumbers?: number[];
  sourceRowOffset: number;
  policy: ImportDuplicatePolicy;
  duplicateKey?: (row: TRow) => string | null | undefined;
}

export interface ModuleCsvImportPolicyData<TRow> {
  rows: TRow[];
  rowNumbers?: number[];
  policy: ImportDuplicatePolicy;
  duplicates: ImportDuplicateIssue[];
  preErrors?: Array<{ row: number; reason: string; kind?: "duplicate" }>;
  originalTotal?: number;
}

export type ModuleCsvImportPolicyResult<TRow> =
  | { ok: true; data: ModuleCsvImportPolicyData<TRow> }
  | { ok: false; message: string; duplicates: ImportDuplicateIssue[] };

function rejectMessage(duplicates: ImportDuplicateIssue[]): string {
  const rows = duplicates
    .slice(0, 10)
    .map((issue) => issue.row)
    .join(", ");
  const suffix = duplicates.length > 10 ? ", …" : "";
  return `Duplicate rows were found in this import (rows ${rows}${suffix}). Choose a duplicate policy that skips or allows them, or remove the duplicates.`;
}

/**
 * Resolve duplicate rows after the route has validated the submitted rows. `skip` removes later
 * duplicates and records source-row diagnostics for the worker; `reject` refuses the whole
 * request; `allow` is a no-op. The returned row numbers are parallel to the kept rows so the
 * worker can still remap module errors to the original source rows after filtering.
 */
export function resolveModuleCsvImportDuplicates<TRow>(
  input: ModuleCsvImportPolicyInput<TRow>,
): ModuleCsvImportPolicyResult<TRow> {
  const hadRowNumbers = input.rowNumbers !== undefined;
  if (input.policy === "allow") {
    return {
      ok: true,
      data: {
        rows: input.rows,
        ...(hadRowNumbers ? { rowNumbers: input.rowNumbers } : {}),
        policy: "allow",
        duplicates: [],
      },
    };
  }

  const resolved = applyImportDuplicatePolicy({
    rows: input.rows,
    ...(hadRowNumbers ? { rowNumbers: input.rowNumbers } : {}),
    sourceRowOffset: input.sourceRowOffset,
    policy: input.policy,
    ...(input.duplicateKey ? { duplicateKey: input.duplicateKey } : {}),
  });

  if (resolved.duplicates.length === 0) {
    return {
      ok: true,
      data: {
        rows: input.rows,
        ...(hadRowNumbers ? { rowNumbers: input.rowNumbers } : {}),
        policy: input.policy,
        duplicates: [],
      },
    };
  }

  if (input.policy === "reject") {
    return {
      ok: false,
      message: rejectMessage(resolved.duplicates),
      duplicates: resolved.duplicates,
    };
  }

  return {
    ok: true,
    data: {
      rows: resolved.rows,
      // Filtering can leave gaps in the source rows, so always pass the filtered mapping.
      rowNumbers: resolved.rowNumbers,
      policy: "skip",
      duplicates: resolved.duplicates,
      // Skipped on purpose: counted as duplicates, not failures.
      preErrors: resolved.duplicates.map(({ row, reason }) => ({
        row,
        reason,
        kind: "duplicate" as const,
      })),
      originalTotal: resolved.originalTotal,
    },
  };
}
