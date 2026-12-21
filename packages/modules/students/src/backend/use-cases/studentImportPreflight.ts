import {
  studentImportRowSchema,
  validateImportRows,
  type ImportExistingMatch,
  type ModuleImportPreflightResponse,
  type ModuleImportRowError,
} from "@mms/contracts";
import {
  findExistingStudentsForImport,
  type StudentImportIdentity,
} from "./studentImportExisting.js";
import {
  describeStudentImportContactConflict,
  matchStudentImportContact,
} from "./studentImportContactMatch.js";

/** Rows the preflight probes for saved duplicates; bounds the per-row contact lookups. */
const MAX_DUPLICATE_PROBE_ROWS = 500;

/**
 * Read-only dry run of a Students import: the same per-row validation the import job applies,
 * plus the saved students each valid row duplicates, so the dialog can show them before import.
 */
export async function preflightStudentImport(
  rows: unknown[],
  context: { tenant: string; sourceRowOffset: number },
): Promise<ModuleImportPreflightResponse> {
  const validation = validateImportRows(rows, studentImportRowSchema);
  const errors: ModuleImportRowError[] = validation.errors.map((error) => ({
    row: context.sourceRowOffset + error.row,
    reason: error.reason,
  }));
  const candidates: Array<{ row: number; identity: StudentImportIdentity }> = [];
  validation.valid.forEach((valid, index) => {
    const row = context.sourceRowOffset + (validation.rowNumbers[index] ?? index + 1);
    const record = valid as StudentImportIdentity & { name?: string };
    if (!record.name?.trim()) {
      errors.push({ row, reason: "Student Name is required" });
      return;
    }
    candidates.push({ row, identity: record });
  });

  const probed = candidates.slice(0, MAX_DUPLICATE_PROBE_ROWS);
  const matches = await findExistingStudentsForImport(
    context.tenant,
    probed.map((candidate) => candidate.identity),
  );
  const existingMatches: ImportExistingMatch[] = [];
  for (const [index, match] of matches.entries()) {
    const candidate = probed[index]!;
    if (match) {
      existingMatches.push({ row: candidate.row, ...match });
      continue;
    }
    // A new student whose phone/email/ID belongs to someone else fails at import: show it now.
    const contact = await matchStudentImportContact(candidate.identity);
    if (contact.kind === "other") {
      errors.push({ row: candidate.row, reason: describeStudentImportContactConflict(contact) });
    }
  }

  errors.sort((a, b) => a.row - b.row);
  return {
    total: rows.length,
    valid: rows.length - errors.length,
    invalid: errors.length,
    errors: errors.slice(0, 500),
    existingMatches,
  };
}
