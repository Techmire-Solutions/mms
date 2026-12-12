import { normalizeToE164, type Contact } from "@mms/contracts";
import type { ContactsRepository } from "../repository/contactsRepository.js";

type MatchRepo = Pick<ContactsRepository, "findActiveContactsMatchingUniqueValues">;

function nameKey(contact: Partial<Contact>): string {
  const full =
    contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(" ");
  return full.toLowerCase().replace(/\s+/g, " ").trim();
}

function phoneDigitsOf(contact: Partial<Contact>, defaultCountryCode: string): string[] {
  const rows = contact.phones?.length
    ? contact.phones
    : contact.phone
      ? [{ number: String(contact.phone), countryCode: "" }]
      : [];
  return rows
    .map((row) => {
      const raw = String(row.number ?? "").trim();
      if (!raw) return "";
      const e164 = raw.startsWith("+")
        ? raw
        : normalizeToE164(row.countryCode || defaultCountryCode, raw);
      return e164.replace(/\D/g, "");
    })
    .filter(Boolean);
}

function emailsOf(contact: Partial<Contact>): string[] {
  const rows = contact.emails?.length
    ? contact.emails.map((row) => row.address)
    : contact.email
      ? [String(contact.email)]
      : [];
  return rows
    .map((address) =>
      String(address ?? "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
}

/**
 * Re-imported rows (e.g. MMS's own export) carry no id, so each would be created
 * as a new contact and fail on the active phone/email unique indexes. Give a row
 * the id of the existing contact it describes: exactly one active contact that
 * shares a phone or email **and** has the same name. Anything ambiguous is left
 * alone so the write reports the conflict instead of overwriting another person.
 */
export async function matchImportRowsToExistingContacts(
  tenant: string,
  rows: Contact[],
  defaultCountryCode: string,
  repo: MatchRepo,
): Promise<Contact[]> {
  const keys = rows.map((row) =>
    row.id != null && String(row.id).trim()
      ? null
      : { phones: phoneDigitsOf(row, defaultCountryCode), emails: emailsOf(row) },
  );
  const phoneDigits = [...new Set(keys.flatMap((key) => key?.phones ?? []))];
  const emails = [...new Set(keys.flatMap((key) => key?.emails ?? []))];
  if (phoneDigits.length === 0 && emails.length === 0) return rows;

  const existing = await repo.findActiveContactsMatchingUniqueValues(
    tenant,
    { phoneDigits, emails, scalars: [] },
    [],
  );
  if (existing.length === 0) return rows;
  const indexed = existing.map((contact) => ({
    contact,
    name: nameKey(contact),
    phones: new Set(phoneDigitsOf(contact, defaultCountryCode)),
    emails: new Set(emailsOf(contact)),
  }));
  const claimed = new Set<string>();

  return rows.map((row, index) => {
    const key = keys[index];
    if (!key) return row;
    const name = nameKey(row);
    const candidates = indexed.filter(
      (entry) =>
        entry.name === name &&
        (key.phones.some((digits) => entry.phones.has(digits)) ||
          key.emails.some((address) => entry.emails.has(address))),
    );
    if (candidates.length !== 1) return row;
    const id = String(candidates[0].contact.id);
    // Two file rows for the same contact: only the first updates it.
    if (claimed.has(id)) return row;
    claimed.add(id);
    return { ...row, id };
  });
}
