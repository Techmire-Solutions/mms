import type { Contact } from "@mms/contracts";

type ContactPhoneRow = NonNullable<Contact["phones"]>[number];
type ContactEmailRow = NonNullable<Contact["emails"]>[number];
type ContactAddressRow = NonNullable<Contact["addresses"]>[number];

/** Contacts export joins multi-value cells with "; " — split them back into items. */
function splitMulti(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return value
    .split(";")
    .map((part) => part.trim().replace(/^'+/, ""))
    .filter(Boolean);
}

/** Positional split that keeps empty slots so address columns stay aligned. */
function splitAligned(value: unknown): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  return value.split(";").map((part) => part.trim());
}

function buildAddresses(row: Contact): ContactAddressRow[] | undefined {
  const line1 = splitAligned(row.line1);
  const city = splitAligned(row.city);
  const state = splitAligned(row.state);
  const country = splitAligned(row.country);
  const count = Math.max(line1.length, city.length, state.length, country.length);
  if (count <= 1) return undefined;
  const addresses: ContactAddressRow[] = [];
  for (let index = 0; index < count; index += 1) {
    const item = {
      label: "Home",
      line1: line1[index] ?? "",
      city: city[index] ?? "",
      state: state[index] ?? "",
      country: country[index] ?? "",
      isPrimary: addresses.length === 0,
    } as ContactAddressRow;
    if (item.line1 || item.city || item.state || item.country) addresses.push(item);
  }
  return addresses;
}

/**
 * Converts a parsed transfer row into an import record.
 *
 * - Fills `firstName`/`lastName` from the required "Full Name" column.
 * - Expands "; "-joined phone/email/address cells (as written by Contacts export) into
 *   `phones` / `emails` / `addresses` items, so a round-tripped export does not fail
 *   phone/email validation on a multi-value cell.
 */
export function toContactImportRow(row: Contact): Contact {
  const name = row.name?.trim() || [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
  const [derivedFirstName = "", ...derivedLastNameParts] = name.split(/\s+/).filter(Boolean);
  const firstName = row.firstName?.trim() || derivedFirstName;
  const lastName = row.lastName?.trim() || derivedLastNameParts.join(" ");

  const next: Contact = {
    ...row,
    name: name || firstName,
    firstName,
    ...(lastName ? { lastName } : {}),
  };

  const phones = splitMulti(row.phone);
  if (phones.length > 1) {
    delete next.phone;
    next.phones = phones.map(
      (number, index) =>
        ({ label: "Mobile", number, countryCode: "", isPrimary: index === 0 }) as ContactPhoneRow,
    );
  } else if (phones.length === 1) {
    next.phone = phones[0];
  }

  const emails = splitMulti(row.email);
  if (emails.length > 1) {
    delete next.email;
    next.emails = emails.map(
      (address, index) =>
        ({ label: "Personal", address, isPrimary: index === 0 }) as ContactEmailRow,
    );
  } else if (emails.length === 1) {
    next.email = emails[0];
  }

  const addresses = buildAddresses(row);
  if (addresses) {
    delete next.line1;
    delete next.city;
    delete next.state;
    delete next.country;
    next.addresses = addresses;
  }

  return next;
}
