import { buildCsvContent } from "@mms/contracts";
import { saveExportArtifact } from "./exportArtifactService.js";

/**
 * Persists a downloadable CSV of failed/skipped import rows (with their failure reason)
 * so the user can download it from the top Downloads tray, fix the rows, and re-import.
 */
export async function saveContactImportErrorsArtifact(
  userId: string,
  jobId: string,
  payload: { sourceRowOffset?: number; contacts?: Array<Record<string, unknown>> },
  errors: Array<{ row: number; reason: string }>,
): Promise<boolean> {
  if (errors.length === 0) return false;
  const offset = payload.sourceRowOffset ?? 2;
  const rows = errors.map((err) => {
    const contact = payload.contacts?.[err.row - offset] as Record<string, unknown> | undefined;
    const name = String(contact?.name ?? contact?.firstName ?? "");
    const phone = String(contact?.phone ?? "");
    const email = String(contact?.email ?? "");
    return [String(err.row), name, phone, email, err.reason];
  });
  const csv = buildCsvContent([["Row", "Full Name", "Phone", "Email", "Failure Reason"], ...rows]);
  await saveExportArtifact(userId, jobId, csv, "contacts-import-failed.csv");
  return true;
}
