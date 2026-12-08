import { buildMergedContactName } from "./contactMergeSanitizer.js";
import { type Contact, type PhoneNumber as ContactPhone, getContactTags } from "./contactTypes.js";
import { normalizeToE164 } from "../core/phoneUtils.js";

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

  const seenNumbers = new Set<string>();
  const seenLocalNumbers = new Set<string>();
  const mergedPhones: ContactPhone[] = [];
  for (const list of [keep.phones, other.phones]) {
    for (const phone of list ?? []) {
      if (!phone?.number) continue;
      const rawNumber = String(phone.number).trim();
      if (!rawNumber) continue;
      const normalizedNumber = rawNumber.startsWith("+")
        ? rawNumber.replace(/\D/g, "")
        : normalizeToE164(phone.countryCode || "", rawNumber).replace(/\D/g, "");
      if (!normalizedNumber) continue;
      const localDigits = rawNumber.replace(/\D/g, "").replace(/^0+/, "");
      const isLocalDuplicate = localDigits.length >= 7 && seenLocalNumbers.has(localDigits);
      if (!seenNumbers.has(normalizedNumber) && !isLocalDuplicate) {
        seenNumbers.add(normalizedNumber);
        if (localDigits.length >= 7) seenLocalNumbers.add(localDigits);
        mergedPhones.push({ ...phone });
      }
    }
  }
  merged.phones = mergedPhones;

  merged.emails = mergeUniqueEntries(keep.emails, other.emails, (email) =>
    email.address ? email.address.trim().toLowerCase() : null,
  );
  merged.addresses = mergeUniqueEntries(keep.addresses, other.addresses, (addr) =>
    joinKey([addr.line1, addr.city, addr.state, addr.country]),
  );
  merged.socials = mergeUniqueEntries(keep.socials, other.socials, (social) =>
    social.url ? social.url.trim().toLowerCase() : null,
  );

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
