import type { Contact, PhoneNumber as ContactPhone } from "./contactEntityTypes.js";
import { dedupeContactPhones } from "./contactPhoneDedup.js";
import { isValidDobIsoDate } from "../core/ageUtils.js";
import { validatePhoneNumberByCountry } from "../core/phoneCountryRules.js";

const PLACEHOLDER_DASH_RE = /^[—–-]+$/;

/** Read-only / server-owned metadata keys that must never be sent in a merged write payload. */
const STRIPPED_MERGE_METADATA_KEYS = new Set([
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
  "deletedAt",
  "deletedBy",
  "deletionReason",
  "restoredAt",
  "restoredBy",
  "deletedWithCascade",
  "systemTags",
  "tenantId",
  "workspaceSubdomain",
  "workspaceId",
]);

const NESTED_ARRAY_KEYS = [
  "socials",
  "education",
  "experience",
  "skills",
  "bankDetails",
  "relationshipContacts",
  "relationships",
  "activities",
  "attachments",
] as const;

function isPlaceholderOrEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed === "" || PLACEHOLDER_DASH_RE.test(trimmed);
}

function stripNullishAndPlaceholders<T extends Record<string, unknown>>(
  obj: T,
  protectedKeys: ReadonlySet<string> = new Set(),
  dropKeys: ReadonlySet<string> = new Set(),
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (dropKeys.has(key)) continue;
    if (value === null || value === undefined) {
      if (protectedKeys.has(key) && value === null) {
        result[key] = null;
      }
      continue;
    }
    if (!protectedKeys.has(key) && typeof value === "string" && isPlaceholderOrEmpty(value)) {
      continue;
    }
    result[key] = value;
  }
  return result;
}

/**
 * Normalizes a merged Contact object before write-schema validation by stripping
 * read-only/server-owned metadata, null/undefined optional fields, placeholder dashes ("—"),
 * and empty or null-valued nested collection entries.
 */
export function sanitizeMergedContactForWrite<T extends Record<string, unknown>>(raw: T): T {
  const cleaned = stripNullishAndPlaceholders(
    raw,
    new Set(["firstName", "name", "avatar", "lastCheckedAt"]),
    STRIPPED_MERGE_METADATA_KEYS,
  );

  // `firstName` is required by the contact write schema; fall back to `name` when blank.
  if (isPlaceholderOrEmpty(cleaned.firstName)) {
    if (typeof cleaned.name === "string" && !isPlaceholderOrEmpty(cleaned.name)) {
      cleaned.firstName = cleaned.name.trim();
    } else {
      delete cleaned.firstName;
    }
  }
  if (isPlaceholderOrEmpty(cleaned.name)) {
    delete cleaned.name;
  }
  if (typeof cleaned.dob === "string" && !isValidDobIsoDate(cleaned.dob)) {
    delete cleaned.dob;
  }

  if (Array.isArray(cleaned.phones)) {
    const cleanedPhones = cleaned.phones
      .filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) &&
          typeof entry === "object" &&
          !isPlaceholderOrEmpty((entry as { number?: unknown }).number),
      )
      .map((entry) => stripNullishAndPlaceholders(entry, new Set(["number"])));

    // Drop corrupted concatenated legacy duplicates (e.g. `31580130823122392870`)
    // when a valid phone number (`3158013082`) is already present in the merged list.
    const validPhoneDigits = cleanedPhones
      .filter((entry) => {
        const num = typeof entry.number === "string" ? entry.number : "";
        const cc = typeof entry.countryCode === "string" ? entry.countryCode : undefined;
        return validatePhoneNumberByCountry(num, cc).isValid;
      })
      .map((entry) => String(entry.number).replace(/\D/g, ""))
      .filter((digits) => digits.length >= 7);

    cleaned.phones = dedupeContactPhones(
      cleanedPhones.filter((entry) => {
        if (validPhoneDigits.length === 0) return true;
        const num = typeof entry.number === "string" ? entry.number : "";
        const cc = typeof entry.countryCode === "string" ? entry.countryCode : undefined;
        if (validatePhoneNumberByCountry(num, cc).isValid) return true;
        const digits = num.replace(/\D/g, "");
        return !validPhoneDigits.some((validDigits) => digits.includes(validDigits));
      }) as unknown as ContactPhone[],
    );
  }

  if (Array.isArray(cleaned.emails)) {
    cleaned.emails = cleaned.emails
      .filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) &&
          typeof entry === "object" &&
          !isPlaceholderOrEmpty((entry as { address?: unknown }).address),
      )
      .map((entry) => stripNullishAndPlaceholders(entry, new Set(["address"])));
  }

  if (Array.isArray(cleaned.addresses)) {
    cleaned.addresses = cleaned.addresses
      .filter((entry): entry is Record<string, unknown> => {
        if (!entry || typeof entry !== "object") return false;
        const addr = entry as {
          line1?: unknown;
          city?: unknown;
          state?: unknown;
          country?: unknown;
        };
        return !(
          isPlaceholderOrEmpty(addr.line1) &&
          isPlaceholderOrEmpty(addr.city) &&
          isPlaceholderOrEmpty(addr.state) &&
          isPlaceholderOrEmpty(addr.country)
        );
      })
      .map((entry) => stripNullishAndPlaceholders(entry));
  }

  for (const key of NESTED_ARRAY_KEYS) {
    if (Array.isArray(cleaned[key])) {
      cleaned[key] = (cleaned[key] as unknown[])
        .filter(
          (entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object",
        )
        .map((entry) => stripNullishAndPlaceholders(entry));
    }
  }

  return cleaned as T & Contact;
}

/** Joins firstName and lastName without duplicating a trailing surname already in firstName. */
export function buildMergedContactName(
  firstName: string | undefined,
  lastName: string | undefined,
  fallback = "",
): string {
  const first = (firstName || "").trim();
  const last = (lastName || "").trim();
  if (first && last) {
    const f = first.toLowerCase();
    const l = last.toLowerCase();
    return f === l || f.endsWith(` ${l}`) ? first : `${first} ${last}`;
  }
  return first || last || fallback;
}

/** Normalizes a contact merge request body, stripping nullish/placeholder fields from `merged`. */
export function sanitizeContactMergeBody(
  sanitized: Record<string, unknown>,
): Record<string, unknown> {
  if (
    sanitized.merged &&
    typeof sanitized.merged === "object" &&
    !Array.isArray(sanitized.merged)
  ) {
    return {
      ...sanitized,
      merged: sanitizeMergedContactForWrite(sanitized.merged as Record<string, unknown>),
    };
  }
  return sanitized;
}
