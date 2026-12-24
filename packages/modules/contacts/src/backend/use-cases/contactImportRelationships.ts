import type { RelationshipContact } from "@mms/contracts";

const textKey = (value: unknown): string =>
  String(value ?? "")
    .trim()
    .toLowerCase();
const phoneKey = (value: unknown): string =>
  String(value ?? "")
    .replace(/\D/g, "")
    .slice(-10);
const COPIED_TEXT_FIELDS = ["relationship", "phone", "email", "gender"] as const;

/**
 * A Contacts export writes each relationship by name, or by the linked contact's id when the link
 * has no name, and the import drops related-contact ids (they belong to the exporting workspace).
 * Re-importing onto a saved contact would therefore replace every linked relationship with an
 * unlinked, name-only copy. Keep the saved link (its `contactId` and item id) for each incoming
 * relationship that names the same person — by name, by the linked id the export wrote in place of
 * a name (any letter case), or by phone when the row has no name — and take the file's non-empty
 * relationship/phone/email/gender on top. Unmatched incoming items are returned unchanged.
 */
export function keepSavedRelationshipLinks(
  saved: readonly RelationshipContact[] | undefined,
  incoming: RelationshipContact[] | undefined,
): RelationshipContact[] | undefined {
  if (!incoming?.length || !saved?.length) return incoming;
  const pool = saved.filter((item) => !item.inferred);
  const used = new Set<RelationshipContact>();
  return incoming.map((item) => {
    const name = textKey(item.name);
    const phone = phoneKey(item.phone);
    const match = pool.find(
      (candidate) =>
        !used.has(candidate) &&
        (name
          ? textKey(candidate.name) === name || textKey(candidate.contactId) === name
          : phone !== "" && phoneKey(candidate.phone) === phone),
    );
    if (!match) return item;
    used.add(match);
    const merged: RelationshipContact = { ...match };
    for (const field of COPIED_TEXT_FIELDS) {
      const value = item[field]?.trim();
      if (value) merged[field] = value;
    }
    // The export wrote the linked id because the link has no name: keep it nameless.
    if (name && textKey(match.contactId) !== name) merged.name = item.name;
    return merged;
  });
}
