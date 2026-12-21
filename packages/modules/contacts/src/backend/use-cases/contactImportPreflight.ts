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

/**
 * Read-only dry run of a Contacts import batch: the same per-record validation the import route
 * applies, plus the saved contact each valid record matches, so the dialog can list duplicates
 * (and let the user skip or update them) before anything is written.
 */
export async function preflightContactsImport(
  tenant: string,
  records: Array<Record<string, unknown>>,
  options: { rowNumbers?: number[]; sourceRowOffset?: number },
  repo: ContactsRepository = contactsRepository,
): Promise<ModuleImportPreflightResponse> {
  const partition = partitionContactsImportRecords(records, options);
  const writeContext = await loadContactWriteContext();
  const { existing } = await findExistingContactsForImport(
    tenant,
    partition.valid as Contact[],
    writeContext.runtimeDefaults.defaultPhoneCountryCode,
    repo,
  );
  const existingMatches: ImportExistingMatch[] = [];
  existing.forEach((match, index) => {
    const row = partition.rowNumbers[index];
    if (match && row !== undefined) existingMatches.push({ row, ...match });
  });
  return {
    total: records.length,
    valid: partition.valid.length,
    invalid: partition.errors.length,
    errors: partition.errors.slice(0, 500),
    existingMatches,
  };
}
