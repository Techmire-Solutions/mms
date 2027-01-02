import { normalizeToE164, type Contact } from "@mms/contracts";
import type { ContactsRepository } from "../repository/contactsRepository.js";

type MatchRepo = Pick<ContactsRepository, "findActiveContactsMatchingUniqueValues">;

/**
 * Lower-cased full name with repeated adjacent words collapsed, so a surname typed into both
 * name boxes ("Asra Jawed" + "Jawed" → "asra jawed jawed") keys the same as "Asra Jawed".
 */
export function importNameKey(contact: Partial<Contact>): string {
  const full =
    contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(" ");
  const words = full.toLowerCase().split(/\s+/).filter(Boolean);
  return words.filter((word, index) => index === 0 || word !== words[index - 1]).join(" ");
}

/** Lower-cased full name as typed (spaces collapsed, repeated words kept). */
function exactNameKey(contact: Partial<Contact>): string {
  const full =
    contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(" ");
  return full.toLowerCase().split(/\s+/).filter(Boolean).join(" ");
}

/** `YYYY-MM-DD` birth date, or "" when the value is absent or not an ISO date. */
function dobKey(contact: Partial<Contact>): string {
  const raw = String(contact.dob ?? "")
    .trim()
    .slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
}

/** CNIC digits, compared the way the unique check compares them ("42201-…" = "42201 …"). */
function cnicKey(contact: Partial<Contact>): string {
  return String(contact.cnic ?? "").replace(/\D/g, "");
}

/**
 * A name + birth-date match can differ in phone/email (that is why it was not caught by the
 * unique indexes), so keep the existing rows and add the incoming ones instead of replacing
 * them. Duplicates are removed when the record is prepared (`dedupeContactCollections`).
 */
function mergeCollectionsInto(row: Contact, existing: Contact): Contact {
  const merged: Contact = { ...row };
  if (row.phones?.length && existing.phones?.length) {
    const hasPrimary = existing.phones.some((phone) => phone.isPrimary);
    merged.phones = [
      ...existing.phones,
      ...row.phones.map((phone) => (hasPrimary ? { ...phone, isPrimary: false } : phone)),
    ];
  }
  if (row.emails?.length && existing.emails?.length) {
    const hasPrimary = existing.emails.some((email) => email.isPrimary);
    merged.emails = [
      ...existing.emails,
      ...row.emails.map((email) => (hasPrimary ? { ...email, isPrimary: false } : email)),
    ];
  }
  if (row.addresses?.length && existing.addresses?.length) {
    merged.addresses = [...existing.addresses, ...row.addresses];
  }
  if (row.socials?.length && existing.socials?.length) {
    merged.socials = [...existing.socials, ...row.socials];
  }
  return merged;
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

/** Typed (not inferred) relationships, by name/linked id and type: tells identical twins apart. */
function relationshipPrint(contact: Partial<Contact>): string {
  return (contact.relationshipContacts ?? [])
    .filter((item) => item.inferred !== true)
    .map((item) =>
      [item.name || item.contactId || "", item.relationship ?? ""].join(":").trim().toLowerCase(),
    )
    .sort()
    .join("|");
}

/** Everything an export row says about who the person is, in a comparable form. */
function identityPrint(
  name: string,
  dob: string,
  cnic: string,
  phones: Iterable<string>,
  emails: Iterable<string>,
): string {
  const sorted = (values: Iterable<string>) => [...new Set(values)].sort().join(",");
  return [name, dob, cnic, sorted(phones), sorted(emails)].join("|");
}

/**
 * Re-imported rows (e.g. MMS's own export) carry no id, so each would be created
 * as a new contact and fail on the active phone/email unique indexes. Give a row
 * the id of the existing contact it describes: exactly one active contact with the
 * same name that shares a phone or email, **or** the same birth date. A name + birth
 * date match keeps the existing phones/emails and adds the new ones. Anything
 * ambiguous is left alone so the write reports the conflict instead of overwriting
 * another person.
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
      : {
          phones: phoneDigitsOf(row, defaultCountryCode),
          emails: emailsOf(row),
          dob: importNameKey(row) ? dobKey(row) : "",
          cnic: importNameKey(row) ? cnicKey(row) : "",
        },
  );
  const phoneDigits = [...new Set(keys.flatMap((key) => key?.phones ?? []))];
  const emails = [...new Set(keys.flatMap((key) => key?.emails ?? []))];
  const dobs = [...new Set(keys.map((key) => key?.dob ?? "").filter(Boolean))];
  const cnics = [...new Set(keys.map((key) => key?.cnic ?? "").filter(Boolean))];
  const nameOnlyNames = [
    ...new Set(
      rows
        .map((row, index) => {
          const key = keys[index];
          if (!key) return "";
          if (key.phones.length > 0 || key.emails.length > 0 || key.dob || key.cnic) return [];
          // Both spellings: the saved record may keep the doubled surname the file also has.
          return [importNameKey(row), exactNameKey(row)];
        })
        .flat()
        .filter(Boolean),
    ),
  ];
  if (
    phoneDigits.length === 0 &&
    emails.length === 0 &&
    dobs.length === 0 &&
    cnics.length === 0 &&
    nameOnlyNames.length === 0
  ) {
    return rows;
  }

  const existing = await repo.findActiveContactsMatchingUniqueValues(
    tenant,
    {
      phoneDigits,
      emails,
      scalars: [
        ...dobs.map((normalized) => ({ fieldKey: "dob", normalized })),
        ...cnics.map((normalized) => ({ fieldKey: "cnic", normalized })),
      ],
      ...(nameOnlyNames.length > 0 ? { names: nameOnlyNames } : {}),
    },
    [],
  );
  if (existing.length === 0) return rows;
  const indexed = existing.map((contact) => ({
    contact,
    name: importNameKey(contact),
    dob: dobKey(contact),
    cnic: cnicKey(contact),
    phones: new Set(phoneDigitsOf(contact, defaultCountryCode)),
    emails: new Set(emailsOf(contact)),
  }));
  const claimed = new Set<string>();
  // Pass 1: a row identical to a saved contact (same name, birth date, National ID, phones and
  // emails) is that contact, even when an earlier import left a second same-name record behind.
  // The name as typed is tried first, so "Azra Batool Batool" pairs with its own saved record
  // before the looser key lets it claim a saved "Azra Batool" twin.
  const exact: Array<string | undefined> = rows.map(() => undefined);
  for (const nameOf of [exactNameKey, importNameKey]) {
    const entryPrints = indexed.map((entry) =>
      identityPrint(nameOf(entry.contact), entry.dob, entry.cnic, entry.phones, entry.emails),
    );
    rows.forEach((row, index) => {
      const key = keys[index];
      const name = nameOf(row);
      if (!key || !name || exact[index]) return;
      const print = identityPrint(name, key.dob, key.cnic, key.phones, key.emails);
      const hits = indexed.filter(
        (entry, entryIndex) =>
          entryPrints[entryIndex] === print && !claimed.has(String(entry.contact.id)),
      );
      // Twins share every identity field: prefer the one whose relationships the row repeats.
      const relationships = relationshipPrint(row);
      const hit =
        hits.find((entry) => relationshipPrint(entry.contact) === relationships) ?? hits[0];
      if (!hit) return;
      claimed.add(String(hit.contact.id));
      exact[index] = String(hit.contact.id);
    });
  }

  return rows.map((row, index) => {
    const key = keys[index];
    if (!key) return row;
    const exactId = exact[index];
    if (exactId) return { ...row, id: exactId };
    const name = importNameKey(row);
    // Saved contacts another row already claimed are out: the rest may now be unambiguous.
    const sameName = indexed.filter(
      (entry) => entry.name === name && !claimed.has(String(entry.contact.id)),
    );
    // A CNIC belongs to one person: it settles a name that an earlier import left on two records.
    const byCnic = key.cnic ? sameName.filter((entry) => entry.cnic === key.cnic) : [];
    const byUnique = sameName.filter(
      (entry) =>
        key.phones.some((digits) => entry.phones.has(digits)) ||
        key.emails.some((address) => entry.emails.has(address)),
    );
    // A shared phone/email wins; the birth date is only a fallback for rows that share neither.
    const byDob =
      byUnique.length === 0 && key.dob ? sameName.filter((entry) => entry.dob === key.dob) : [];
    const byIdentity = byCnic.length > 0 ? byCnic : byUnique;
    const isNameOnly =
      key.phones.length === 0 && key.emails.length === 0 && !key.dob && !key.cnic && name !== "";
    const candidates =
      byIdentity.length > 0
        ? byIdentity
        : byDob.length > 0
          ? byDob
          : isNameOnly && sameName.length === 1
            ? sameName
            : [];
    if (candidates.length !== 1) return row;
    const match = candidates[0].contact;
    const id = String(match.id);
    // Two file rows for the same contact: only the first updates it.
    if (claimed.has(id)) return row;
    claimed.add(id);
    return byIdentity.length > 0 ? { ...row, id } : { ...mergeCollectionsInto(row, match), id };
  });
}
