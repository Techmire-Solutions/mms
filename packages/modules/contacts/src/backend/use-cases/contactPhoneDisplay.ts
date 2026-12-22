import type { Contact } from "@mms/contracts";

/** Phone numbers exactly as the caller typed them (item numbers first, then the scalar). */
function typedPhones(input: Partial<Contact> | undefined): string[] {
  if (!input) return [];
  const items = Array.isArray(input.phones) ? input.phones.map((phone) => phone?.number) : [];
  return [...items, input.phone]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);
}

/**
 * Shows a conflicting phone (stored as E.164 digits, e.g. "923051112222") the way the user
 * typed it ("0305 1112222"), so an error names a number they recognise. A typed number matches
 * when its digits equal the key, or its national digits (leading zeros dropped) end it.
 * Falls back to `fallback` (default: the stored value) when nothing typed matches.
 */
export function typedPhoneForDigits(
  digits: string,
  input?: Partial<Contact>,
  fallback = digits,
): string {
  const key = digits.replace(/\D/g, "");
  for (const typed of typedPhones(input)) {
    const typedDigits = typed.replace(/\D/g, "");
    const national = typedDigits.replace(/^0+/, "");
    if (typedDigits === key || (national.length >= 7 && key.endsWith(national))) return typed;
  }
  return fallback;
}
