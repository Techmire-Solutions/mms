import { buildCsvContent } from "@mms/contracts";
import { saveExportArtifact } from "./exportArtifactService.js";

type ImportRowIssue = { row: number; reason: string; kind?: "duplicate" };
type ImportJobRows = {
  sourceRowOffset?: number;
  rowNumbers?: number[];
  contacts?: Array<Record<string, unknown>>;
};

/** Excel opens a CSV without a byte-order mark as ANSI and garbles non-ASCII text. */
const UTF8_BOM = "\uFEFF";

function firstOf(list: unknown, key: string): string {
  if (!Array.isArray(list)) return "";
  const items: unknown[] = list;
  const records = items.filter(
    (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
  );
  const primary = records.find((item) => item.isPrimary === true) ?? records[0];
  return String(primary?.[key] ?? "");
}

function nameOf(contact: Record<string, unknown> | undefined): string {
  if (!contact) return "";
  const full = String(contact.name ?? "").trim();
  if (full) return full;
  return [contact.firstName, contact.lastName].filter(Boolean).map(String).join(" ");
}

/**
 * The failed/skipped rows report. Each issue's `row` is the source-file row the job recorded
 * (`rowNumbers[index]`, else `sourceRowOffset + index + 1`), so the contact is looked up through
 * that same mapping: rows the file check dropped leave gaps an index offset cannot express.
 * Real failures come first; rows skipped because they are already saved follow.
 */
export function buildContactImportErrorsCsv(
  payload: ImportJobRows,
  errors: ImportRowIssue[],
): string {
  const contacts = payload.contacts ?? [];
  const offset = payload.sourceRowOffset ?? 0;
  const rowNumbers =
    Array.isArray(payload.rowNumbers) && payload.rowNumbers.length === contacts.length
      ? payload.rowNumbers
      : undefined;
  const byRow = new Map<number, Record<string, unknown>>();
  contacts.forEach((contact, index) => {
    byRow.set(rowNumbers?.[index] ?? offset + index + 1, contact);
  });
  const ordered = [
    ...errors.filter((issue) => issue.kind !== "duplicate"),
    ...errors.filter((issue) => issue.kind === "duplicate"),
  ];
  const rows = ordered.map((issue) => {
    const contact = byRow.get(issue.row);
    const phone = String(contact?.phone ?? "") || firstOf(contact?.phones, "number");
    const email = String(contact?.email ?? "") || firstOf(contact?.emails, "address");
    const status = issue.kind === "duplicate" ? "Already saved (skipped)" : "Failed";
    return [String(issue.row), status, nameOf(contact), phone, email, issue.reason];
  });
  const header = ["Row", "Status", "Full Name", "Phone", "Email", "Reason"];
  return UTF8_BOM + buildCsvContent([header, ...rows]);
}

/**
 * Persists a downloadable CSV of failed/skipped import rows (with their reason)
 * so the user can download it from the top Downloads tray, fix the rows, and re-import.
 */
export async function saveContactImportErrorsArtifact(
  userId: string,
  jobId: string,
  payload: ImportJobRows,
  errors: ImportRowIssue[],
): Promise<boolean> {
  if (errors.length === 0) return false;
  const csv = buildContactImportErrorsCsv(payload, errors);
  await saveExportArtifact(userId, jobId, csv, "contacts-import-failed.csv");
  return true;
}
