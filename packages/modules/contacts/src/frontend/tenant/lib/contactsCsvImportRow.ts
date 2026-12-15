import type { Contact } from "@mms/contracts";

type ContactPhoneRow = NonNullable<Contact["phones"]>[number];
type ContactEmailRow = NonNullable<Contact["emails"]>[number];
type ContactAddressRow = NonNullable<Contact["addresses"]>[number];
type ContactSocialRow = NonNullable<Contact["socials"]>[number];

/**
 * Import-only columns the Contacts export writes next to the value columns (one "; "-joined slot
 * per item). They shape the item arrays and are never sent to the API as fields of their own.
 */
const ITEM_DETAIL_KEYS = [
  "phoneLabel",
  "phoneCountryCode",
  "emailLabel",
  "addressLabel",
  "socialPlatform",
  "socialUrl",
] as const;

function detailCells(row: Contact, key: (typeof ITEM_DETAIL_KEYS)[number]): string[] {
  // The export prefixes cells such as "+92" with "'" so spreadsheets keep them as text.
  return splitAligned(row[key]).map((cell) => cell.replace(/^'+/, ""));
}

function hasAnyValue(values: readonly string[]): boolean {
  return values.some((value) => value.length > 0);
}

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
  const labels = detailCells(row, "addressLabel");
  const count = Math.max(line1.length, city.length, state.length, country.length);
  // One address with no type stays on the flat columns; a type or a second address needs items.
  if (count === 0 || (count === 1 && !hasAnyValue(labels))) return undefined;
  const addresses: ContactAddressRow[] = [];
  for (let index = 0; index < count; index += 1) {
    const item = {
      label: labels[index] || "Home",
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

function buildSocials(row: Contact): ContactSocialRow[] | undefined {
  const platforms = detailCells(row, "socialPlatform");
  const urls = detailCells(row, "socialUrl");
  const socials: ContactSocialRow[] = [];
  urls.forEach((url, index) => {
    if (url) socials.push({ platform: platforms[index] || "Website", url } as ContactSocialRow);
  });
  return socials.length > 0 ? socials : undefined;
}

/**
 * Converts a parsed transfer row into an import record.
 *
 * - Fills `firstName`/`lastName` from the required "Full Name" column.
 * - Expands "; "-joined phone/email/address cells (as written by Contacts export) into
 *   `phones` / `emails` / `addresses` items, so a round-tripped export does not fail
 *   phone/email validation on a multi-value cell.
 * - Applies the export's per-item detail columns (phone type and country code, email type,
 *   address type) to those items, and rebuilds social links from platform + URL columns.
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

  for (const key of ITEM_DETAIL_KEYS) delete next[key];

  const phones = splitMulti(row.phone);
  const phoneLabels = detailCells(row, "phoneLabel");
  const phoneCodes = detailCells(row, "phoneCountryCode");
  if (phones.length > 1 || (phones.length === 1 && hasAnyValue([...phoneLabels, ...phoneCodes]))) {
    delete next.phone;
    next.phones = phones.map(
      (number, index) =>
        ({
          label: phoneLabels[index] || "Mobile",
          number,
          countryCode: phoneCodes[index] ?? "",
          isPrimary: index === 0,
        }) as ContactPhoneRow,
    );
  } else if (phones.length === 1) {
    next.phone = phones[0];
  }

  const emails = splitMulti(row.email);
  const emailLabels = detailCells(row, "emailLabel");
  if (emails.length > 1 || (emails.length === 1 && hasAnyValue(emailLabels))) {
    delete next.email;
    next.emails = emails.map(
      (address, index) =>
        ({
          label: emailLabels[index] || "Personal",
          address,
          isPrimary: index === 0,
        }) as ContactEmailRow,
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

  const socials = buildSocials(row);
  if (socials) next.socials = socials;

  return next;
}
