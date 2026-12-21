import type { Contact } from "@mms/contracts";

type ContactEmailRow = NonNullable<Contact["emails"]>[number];
type ContactAddressRow = NonNullable<Contact["addresses"]>[number];

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * Turns flat `email` / address scalars into the item rows the database stores, when the caller
 * sent no `emails` / `addresses` arrays. Imports (a file with an "Email Address" or "City" column
 * but no "Email Type" / "Address Type" column) and the Students import send flat values; without
 * this they were accepted and silently dropped. Phones get the same treatment in
 * `normalizeContactPhones`. An explicit array (even `[]`) always wins.
 */
export function foldContactScalarItems(contact: Contact): Contact {
  const next: Contact = { ...contact };
  const email = text(contact.email);
  if (!Array.isArray(contact.emails) && email) {
    next.emails = [{ label: "Personal", address: email, isPrimary: true } as ContactEmailRow];
  }
  const line1 = text(contact.line1) || text(contact.address);
  const city = text(contact.city);
  const state = text(contact.state);
  const country = text(contact.country);
  if (!Array.isArray(contact.addresses) && (line1 || city || state || country)) {
    next.addresses = [
      { label: "Home", line1, city, state, country, isPrimary: true } as ContactAddressRow,
    ];
  }
  return next;
}
