import { buildMergedContactName } from "./contactMergeSanitizer.js";
import { dedupeContactPhones } from "./contactPhoneDedup.js";
import { normalizeUniqueContactFieldValue } from "./contactUniqueFieldValues.js";
import { type Contact, getContactTags } from "./contactTypes.js";

export { dedupeContactPhones } from "./contactPhoneDedup.js";

const EXCLUDED_MERGE_KEYS = new Set([
  "id",
  "name",
  "phones",
  "emails",
  "addresses",
  "socials",
  "education",
  "experience",
  "skills",
  "bankDetails",
  "relationshipContacts",
  "relationships",
  "activities",
  "attachments",
  "tag",
  "tags",
  "notes",
  "createdAt",
  "updatedAt",
]);

function mergeUniqueEntries<T extends object>(
  first: readonly (T | undefined)[] | undefined,
  second: readonly (T | undefined)[] | undefined,
  getKey: (item: T) => string | null,
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const list of [first, second]) {
    for (const item of list ?? []) {
      if (!item) continue;
      const key = getKey(item);
      if (key === null || seen.has(key)) continue;
      seen.add(key);
      out.push({ ...item });
    }
  }
  return out;
}

/**
 * Comparison key for a social link: scheme, `www.`, trailing slashes, query-free case and
 * surrounding space are presentation, so `https://www.facebook.com/x/` and `facebook.com/x`
 * are the same link.
 */
export function socialLinkKey(url: string | undefined | null): string | null {
  const trimmed = String(url ?? "")
    .trim()
    .toLowerCase();
  if (!trimmed) return null;
  return trimmed
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

const emailKey = (email: { address?: string }): string | null =>
  email.address ? email.address.trim().toLowerCase() : null;

const addressKey = (addr: { line1?: string; city?: string; state?: string; country?: string }) =>
  joinKey([addr.line1, addr.city, addr.state, addr.country]) || null;

const socialKey = (social: { url?: string }): string | null => socialLinkKey(social.url);

function joinKey(segments: ReadonlyArray<string | number | undefined | null>): string {
  return segments
    .filter((segment): segment is string | number => Boolean(segment))
    .map((segment) => String(segment).trim().toLowerCase())
    .join("|");
}

function assignOptionalMergedArray<K extends keyof Contact>(
  target: Contact,
  key: K,
  items: NonNullable<Contact[K]> & unknown[],
): void {
  if (items.length > 0) {
    target[key] = items;
  } else {
    delete target[key];
  }
}

/**
 * Merge two contacts into one. **Conservative union policy:** `keep` (the local
 * survivor) wins on every scalar; collections are unioned, never replaced, so a
 * value already on the local contact is never overwritten by the merged-away
 * record. Phones are deduped by country-aware E.164 digits so the same number in
 * different formats (`0300…` vs `+92300…`) collapses to a single row.
 */
export const mergeContacts = (keep: Contact, other: Contact): Contact => {
  const merged: Contact = { ...keep };
  const keepId = keep.id != null ? String(keep.id) : "";
  const otherId = other.id != null ? String(other.id) : "";

  for (const key of Object.keys(other)) {
    if (EXCLUDED_MERGE_KEYS.has(key)) continue;
    if (merged[key] === undefined || merged[key] === null || merged[key] === "") {
      merged[key] = other[key];
    }
  }

  merged.name = buildMergedContactName(
    merged.firstName as string | undefined,
    merged.lastName as string | undefined,
    merged.name,
  );

  const combinedTags = [...new Set([...getContactTags(keep), ...getContactTags(other)])];
  if (combinedTags.length > 0) {
    merged.tags = combinedTags;
    merged.tag = combinedTags.join(", ");
  }

  const keepNotes = typeof keep.notes === "string" ? keep.notes.trim() : "";
  const otherNotes = typeof other.notes === "string" ? other.notes.trim() : "";
  if (!keepNotes) {
    if (otherNotes) merged.notes = other.notes;
  } else if (otherNotes && otherNotes !== keepNotes) {
    merged.notes = `${keep.notes}\n\n${other.notes}`;
  }

  merged.phones = dedupeContactPhones([...(keep.phones ?? []), ...(other.phones ?? [])]);

  merged.emails = mergeUniqueEntries(keep.emails, other.emails, emailKey);
  merged.addresses = mergeUniqueEntries(keep.addresses, other.addresses, addressKey);
  merged.socials = mergeUniqueEntries(keep.socials, other.socials, socialKey);

  assignOptionalMergedArray(
    merged,
    "education",
    mergeUniqueEntries(keep.education, other.education, (edu) =>
      edu.institution ? joinKey([edu.degree, edu.institution, edu.fieldOfStudy, edu.year]) : null,
    ),
  );
  assignOptionalMergedArray(
    merged,
    "experience",
    mergeUniqueEntries(keep.experience, other.experience, (exp) =>
      exp.organization && exp.title ? joinKey([exp.title, exp.organization, exp.startDate]) : null,
    ),
  );
  assignOptionalMergedArray(
    merged,
    "skills",
    mergeUniqueEntries(keep.skills, other.skills, (skill) =>
      skill.name ? joinKey([skill.name, skill.category]) : null,
    ),
  );
  assignOptionalMergedArray(
    merged,
    "bankDetails",
    mergeUniqueEntries(keep.bankDetails, other.bankDetails, (bank) =>
      bank.accountNumber ? joinKey([bank.bankName, bank.accountNumber]) : null,
    ),
  );

  merged.relationshipContacts = mergeUniqueEntries(
    keep.relationshipContacts,
    other.relationshipContacts,
    (link) => {
      if (!link.contactId) return null;
      const targetId = String(link.contactId);
      if ((keepId && targetId === keepId) || (otherId && targetId === otherId)) return null;
      return `${link.contactId}-${link.relationship}`;
    },
  );

  assignOptionalMergedArray(
    merged,
    "activities",
    mergeUniqueEntries(keep.activities, other.activities, (act) =>
      act.content
        ? `${act.id || ""}|${act.type || ""}|${act.date || ""}|${act.content.trim()}`
        : null,
    ),
  );
  assignOptionalMergedArray(
    merged,
    "attachments",
    mergeUniqueEntries(keep.attachments, other.attachments, (att) => {
      if (!att.url && !att.name) return null;
      return att.url
        ? att.url.trim().toLowerCase()
        : `${att.name.trim().toLowerCase()}|${att.size || 0}`;
    }),
  );

  return merged;
};

/**
 * Collapses repeated entries inside one contact's phone, email, address and social lists
 * (same keys as {@link mergeContacts}). Only lists that are present are touched, so a partial
 * patch never gains keys. Every server write runs this, so a re-imported row or a stale merge
 * payload can no longer store the same link or number twice.
 */
export function dedupeContactCollections<T extends Contact>(contact: T): T {
  const next: T = { ...contact };
  if (Array.isArray(contact.phones)) {
    // Exact same number only (country code + digits); format variants are the merge's job.
    const seen = new Map<string, number>();
    const phones: NonNullable<Contact["phones"]> = [];
    for (const phone of contact.phones) {
      if (!phone) continue;
      const key = normalizeUniqueContactFieldValue("phones", "number", phone.number, {
        row: { countryCode: phone.countryCode, number: phone.number },
      });
      const existing = key ? seen.get(key) : undefined;
      if (existing === undefined) {
        if (key) seen.set(key, phones.length);
        phones.push(phone);
      } else if (phone.isPrimary && phones[existing]) {
        phones[existing] = { ...phones[existing], isPrimary: true };
      }
    }
    next.phones = phones;
  }
  if (Array.isArray(contact.emails)) {
    next.emails = mergeUniqueEntries(contact.emails, undefined, emailKey);
  }
  if (Array.isArray(contact.addresses)) {
    // Blank-key rows (no address fields) are dropped by the key; keep them as typed.
    const blank = contact.addresses.filter((addr) => addr && addressKey(addr) === null);
    next.addresses = [...mergeUniqueEntries(contact.addresses, undefined, addressKey), ...blank];
  }
  if (Array.isArray(contact.socials)) {
    const blank = contact.socials.filter((social) => social && socialKey(social) === null);
    next.socials = [...mergeUniqueEntries(contact.socials, undefined, socialKey), ...blank];
  }
  return next;
}
