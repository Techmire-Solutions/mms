import type { Contact } from "@mms/contracts";
import { normalizeWhatsAppStatus, takeContactsExtraImportColumns } from "@mms/contracts";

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

/** "Yes"/"No" cells of a per-item flag column; an empty slot keeps the default. */
function flagAt(cells: readonly string[], index: number): boolean | undefined {
  const cell = cells[index]?.trim().toLowerCase();
  if (!cell) return undefined;
  return cell === "yes" || cell === "true" || cell === "1" || cell === "y";
}

type DetailReader = (key: string) => string[];

function buildAddresses(row: Contact, detail: DetailReader): ContactAddressRow[] | undefined {
  const line1 = splitAligned(row.line1);
  const city = splitAligned(row.city);
  const state = splitAligned(row.state);
  const country = splitAligned(row.country);
  const labels = detailCells(row, "addressLabel");
  const primaries = detail("address_isPrimary");
  const count = Math.max(line1.length, city.length, state.length, country.length);
  // One address with no type stays on the flat columns; a type or a second address needs items.
  if (count === 0 || (count === 1 && !hasAnyValue([...labels, ...primaries]))) return undefined;
  const addresses: ContactAddressRow[] = [];
  for (let index = 0; index < count; index += 1) {
    const item = {
      label: labels[index] || "Home",
      line1: line1[index] ?? "",
      city: city[index] ?? "",
      state: state[index] ?? "",
      country: country[index] ?? "",
      isPrimary: flagAt(primaries, index) ?? addresses.length === 0,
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
 * - Applies the export's per-item detail columns (phone type, country code, primary flag and
 *   WhatsApp status, email type and flags, address type and primary flag) to those items, and
 *   rebuilds social links from platform + URL columns.
 * - Rebuilds education, jobs, skills, relationships and bank accounts from the full export's
 *   columns, so an exported file comes back complete instead of failing or losing data.
 */
export function toContactImportRow(row: Contact): Contact {
  const name = row.name?.trim() || [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
  const [derivedFirstName = "", ...derivedLastNameParts] = name.split(/\s+/).filter(Boolean);
  // Split the full name only when the file gave neither part: a blank Last Name next to a
  // filled First Name is how the record is saved, not a surname to guess.
  const typedFirst = row.firstName?.trim() ?? "";
  const typedLast = row.lastName?.trim() ?? "";
  const splitName = !typedFirst && !typedLast;
  const firstName = typedFirst || derivedFirstName;
  const lastName = typedLast || (splitName ? derivedLastNameParts.join(" ") : "");

  const extra = takeContactsExtraImportColumns(row);
  const { detail } = extra;
  const next: Contact = {
    ...row,
    ...extra.fields,
    name: name || firstName,
    firstName,
    ...(lastName ? { lastName } : {}),
  };

  for (const key of ITEM_DETAIL_KEYS) delete next[key];
  for (const key of extra.extraKeys) {
    if (!(key in extra.fields)) delete next[key];
  }

  const phones = splitMulti(row.phone);
  const phoneLabels = detailCells(row, "phoneLabel");
  const phoneCodes = detailCells(row, "phoneCountryCode");
  const phonePrimaries = detail("phone_isPrimary");
  const phoneStatuses = detail("phone_whatsappStatus");
  const phoneDetails = [...phoneLabels, ...phoneCodes, ...phonePrimaries, ...phoneStatuses];
  if (phones.length > 1 || (phones.length === 1 && hasAnyValue(phoneDetails))) {
    delete next.phone;
    next.phones = phones.map((number, index) => {
      const whatsappStatus = normalizeWhatsAppStatus(phoneStatuses[index]);
      return {
        label: phoneLabels[index] || "Mobile",
        number,
        countryCode: phoneCodes[index] ?? "",
        isPrimary: flagAt(phonePrimaries, index) ?? index === 0,
        ...(whatsappStatus ? { whatsappStatus } : {}),
      } as ContactPhoneRow;
    });
  } else if (phones.length === 1) {
    next.phone = phones[0];
  }

  const emails = splitMulti(row.email);
  const emailLabels = detailCells(row, "emailLabel");
  const emailPrimaries = detail("email_isPrimary");
  const emailVerified = detail("email_isVerified");
  const emailDetails = [...emailLabels, ...emailPrimaries, ...emailVerified];
  if (emails.length > 1 || (emails.length === 1 && hasAnyValue(emailDetails))) {
    delete next.email;
    next.emails = emails.map((address, index) => {
      const isVerified = flagAt(emailVerified, index);
      return {
        label: emailLabels[index] || "Personal",
        address,
        isPrimary: flagAt(emailPrimaries, index) ?? index === 0,
        ...(isVerified !== undefined ? { isVerified } : {}),
      } as ContactEmailRow;
    });
  } else if (emails.length === 1) {
    next.email = emails[0];
  }

  const addresses = buildAddresses(row, detail);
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
