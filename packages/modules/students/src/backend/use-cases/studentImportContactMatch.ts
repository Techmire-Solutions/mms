import { normalizeToE164 } from "@mms/contracts";
import { findContactsMatchingUniqueValues, loadContactRuntimeDefaults } from "../deps.js";

/** Identity fields of an import row used to find the person contact it describes. */
export interface StudentImportContactIdentity {
  name?: string;
  phone?: string;
  email?: string;
  cnic?: string;
}

/**
 * The person contact an import row resolves to:
 * - `none`: no saved contact has the row's phone, email or National ID (a new contact is created);
 * - `same`: a saved contact with that value and the same name (it is reused);
 * - `other`: the value belongs to a differently named person, so linking would attach the
 *   student to the wrong person (e.g. a sibling sharing the family phone).
 */
export type StudentImportContactMatch =
  | { kind: "none" }
  | { kind: "same"; contactId: string }
  | { kind: "other"; contactId: string; contactName: string; matchedOn: string };

interface MatchedContact {
  id: string | number;
  name?: string;
  firstName?: string;
  lastName?: string;
  cnic?: string;
  phones?: Array<{ number?: string }>;
  emails?: Array<{ address?: string }>;
}

const onlyDigits = (value: string): string => value.replace(/\D/g, "");

/**
 * Digits a phone is stored under: "03001234567" with the workspace default "+92" is
 * "923001234567". The raw digits are kept too, for numbers typed with a country code.
 */
async function importPhoneDigits(phone: string): Promise<string[]> {
  const raw = onlyDigits(phone);
  if (!raw) return [];
  if (phone.trim().startsWith("+")) return [raw];
  const { defaultPhoneCountryCode = "" } = await loadContactRuntimeDefaults();
  const e164 = defaultPhoneCountryCode
    ? onlyDigits(normalizeToE164(defaultPhoneCountryCode, phone))
    : "";
  return [...new Set([e164, raw].filter(Boolean))];
}

/** Case- and spacing-insensitive person name, so "zayd  ibn ali" equals "Zayd Ibn Ali". */
export function normalizeImportPersonName(value: string | undefined): string {
  return (value ?? "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function contactDisplayName(contact: MatchedContact): string {
  return (
    contact.name?.trim() ||
    [contact.firstName, contact.lastName].filter(Boolean).join(" ").trim() ||
    String(contact.id)
  );
}

function describeMatchedValue(contact: MatchedContact, row: StudentImportContactIdentity): string {
  const phone = onlyDigits(row.phone ?? "");
  const email = (row.email ?? "").trim().toLowerCase();
  const tail = phone.slice(-9);
  if (phone && contact.phones?.some((p) => onlyDigits(p.number ?? "").endsWith(tail))) {
    return "Phone Number";
  }
  if (email && contact.emails?.some((e) => (e.address ?? "").trim().toLowerCase() === email)) {
    return "Email Address";
  }
  return "National ID";
}

/** Finds the saved contact an import row's phone, email or National ID belongs to. */
export async function matchStudentImportContact(
  row: StudentImportContactIdentity,
): Promise<StudentImportContactMatch> {
  const phone = row.phone?.trim() ?? "";
  const email = row.email?.trim() ?? "";
  const cnic = row.cnic?.trim() ?? "";
  if (!phone && !email && !cnic) return { kind: "none" };
  const matches = (await findContactsMatchingUniqueValues({
    phoneDigits: phone ? await importPhoneDigits(phone) : [],
    emails: email ? [email.toLowerCase()] : [],
    scalars: cnic ? [{ fieldKey: "cnic", normalized: cnic }] : [],
  })) as MatchedContact[];
  if (matches.length === 0) return { kind: "none" };
  const rowName = normalizeImportPersonName(row.name);
  const same = rowName
    ? matches.find((contact) => normalizeImportPersonName(contactDisplayName(contact)) === rowName)
    : undefined;
  if (same) return { kind: "same", contactId: String(same.id) };
  const [first] = matches;
  return {
    kind: "other",
    contactId: String(first!.id),
    contactName: contactDisplayName(first!),
    matchedOn: describeMatchedValue(first!, row),
  };
}

/** Row error for a value that belongs to a differently named saved person. */
export function describeStudentImportContactConflict(
  match: Extract<StudentImportContactMatch, { kind: "other" }>,
): string {
  return (
    `${match.matchedOn} already belongs to ${match.contactName}. ` +
    "Use this person's own number, email or ID, or leave it blank, so the student is not linked to someone else"
  );
}
