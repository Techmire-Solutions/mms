import type { Contact, ImportExistingMatch } from "@mms/contracts";
import type { ContactsRepository } from "../repository/contactsRepository.js";
import { matchImportRowsToExistingContacts } from "./contactImportMatch.js";

/** A saved contact an import row matches, without the source row number. */
export type ContactExistingMatch = Omit<ImportExistingMatch, "row">;

type ExistingRepo = Pick<
  ContactsRepository,
  "findActiveContactsMatchingUniqueValues" | "findByIds" | "findSummaryByIds"
>;

function displayName(contact: Partial<Contact>): string {
  return (
    contact.name?.trim() ||
    [contact.firstName, contact.lastName].filter(Boolean).join(" ").trim() ||
    "Contact"
  );
}

/**
 * Resolves which import rows describe a contact already saved in the workspace: rows that carry
 * the id of an active contact, and id-less rows the import matcher pins to exactly one contact
 * (same name plus a shared phone/email/National ID or birth date). Returns the matched rows (ids
 * filled in, as the import writes them) and, per row, the saved contact it duplicates.
 */
export async function findExistingContactsForImport(
  tenant: string,
  rows: Contact[],
  defaultCountryCode: string,
  repo: ExistingRepo,
): Promise<{ rows: Contact[]; existing: Array<ContactExistingMatch | null> }> {
  const matched = await matchImportRowsToExistingContacts(tenant, rows, defaultCountryCode, repo);
  const ids = [
    ...new Set(
      matched.flatMap((row) => (row.id != null && String(row.id).trim() ? [String(row.id)] : [])),
    ),
  ];
  if (ids.length === 0) return { rows: matched, existing: matched.map(() => null) };
  const load = repo.findSummaryByIds?.bind(repo) ?? repo.findByIds.bind(repo);
  const saved = (await load(tenant, ids)).filter((contact) => !contact.deletedAt);
  const nameById = new Map(saved.map((contact) => [String(contact.id), displayName(contact)]));
  const existing = matched.map((row, index): ContactExistingMatch | null => {
    const id = row.id != null ? String(row.id) : "";
    const label = id ? nameById.get(id) : undefined;
    if (!label) return null;
    const hadId = rows[index]?.id != null && String(rows[index]?.id).trim() !== "";
    return {
      existingId: id,
      existingLabel: label,
      matchedOn: hadId ? "Contact ID" : "Name with phone, email, National ID or birth date",
    };
  });
  return { rows: matched, existing };
}

/** The user-facing reason recorded for a row skipped because it duplicates a saved contact. */
export function describeSkippedContactDuplicate(match: ContactExistingMatch): string {
  return `Already exists: ${match.existingLabel} (same ${match.matchedOn}) — skipped`;
}
