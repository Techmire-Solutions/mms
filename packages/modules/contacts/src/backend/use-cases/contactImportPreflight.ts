import {
  partitionContactsImportRecords,
  type Contact,
  type ImportExistingMatch,
  type ModuleImportPreflightResponse,
} from "@mms/contracts";
import type { ContactsRepository } from "../repository/contactsRepository.js";
import { contactsRepository } from "../repository/contactsRepositoryAdapter.js";
import { loadContactWriteContext } from "./contactWriteContext.js";
import { findExistingContactsForImport } from "./contactImportExisting.js";
import { findContactImportConflicts } from "./contactImportConflicts.js";
import { previewContactImportChanges } from "./contactImportChangePreview.js";
import { findContactImportFieldIssues } from "./contactImportRequiredFields.js";
import {
  applyImportClearedFields,
  labelEmptiedChanges,
  takeImportClearedFields,
} from "./contactImportClearedFields.js";

/**
 * Read-only dry run of a Contacts import batch: the same per-record validation the import route
 * applies, plus the saved contact each valid record matches, so the dialog can list duplicates
 * (and let the user skip or update them) before anything is written.
 */
export async function preflightContactsImport(
  tenant: string,
  records: Array<Record<string, unknown>>,
  options: {
    rowNumbers?: number[];
    sourceRowOffset?: number;
    viewerRole?: string;
    language?: string;
  },
  repo: ContactsRepository = contactsRepository,
): Promise<ModuleImportPreflightResponse> {
  const partition = partitionContactsImportRecords(records, options);
  // Blank cells are shown as emptied fields whether or not the import will erase them.
  const blankColumns = partition.valid.map((record) => takeImportClearedFields(record));
  const writeContext = await loadContactWriteContext();
  const { rows, existing, saved } = await findExistingContactsForImport(
    tenant,
    partition.valid as Contact[],
    writeContext.runtimeDefaults.defaultPhoneCountryCode,
    repo,
  );
  const existingMatches: ImportExistingMatch[] = [];
  for (const [index, match] of existing.entries()) {
    const row = partition.rowNumbers[index];
    const savedContact = match ? saved.get(match.existingId) : undefined;
    const incoming = rows[index];
    if (!match || row === undefined) continue;
    // What "update the saved record" would change, so an edited row reads differently from an
    // untouched one in the review.
    const cleared = incoming ? applyImportClearedFields(incoming, blankColumns[index] ?? []) : null;
    const diff =
      savedContact && cleared
        ? await previewContactImportChanges(
            savedContact,
            cleared.row,
            writeContext,
            options.viewerRole,
          )
        : undefined;
    const changes = diff && cleared ? labelEmptiedChanges(diff, cleared.labels) : undefined;
    existingMatches.push({ row, ...match, ...(changes ? { changes } : {}) });
  }
  const conflicts = await findContactImportConflicts(
    tenant,
    partition.valid as Contact[],
    existing.map((match) => match !== null),
    writeContext,
    repo,
  );
  const fieldIssues = await findContactImportFieldIssues(
    tenant,
    rows,
    existing.map((match) => (match ? saved.get(match.existingId) : undefined)),
    writeContext,
    options,
  );
  const errors = [...partition.errors];
  conflicts.forEach((conflict, index) => {
    const reason = fieldIssues[index] ?? conflict;
    const row = partition.rowNumbers[index];
    if (reason && row !== undefined) errors.push({ row, reason });
  });
  errors.sort((a, b) => a.row - b.row);
  return {
    total: records.length,
    valid: records.length - errors.length,
    invalid: errors.length,
    errors: errors.slice(0, 500),
    existingMatches,
  };
}
