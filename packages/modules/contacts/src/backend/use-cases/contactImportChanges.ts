import { type Contact, getContactTags } from "@mms/contracts";

/** Contact properties an import can change, with the export column label shown to the user. */
const SCALAR_FIELDS: ReadonlyArray<readonly [keyof Contact, string]> = [
  ["name", "Full Name"],
  ["firstName", "First Name"],
  ["lastName", "Last Name"],
  ["fatherName", "Father Name"],
  ["gender", "Gender"],
  ["dob", "Date of Birth"],
  ["cnic", "CNIC / National ID"],
  ["isSyed", "Is Syed"],
  ["avatar", "Avatar URL"],
  ["notes", "Notes"],
  ["whatsappStatus", "WhatsApp Status"],
  ["aiSummary", "AI Summary"],
];
const COLLECTION_FIELDS: ReadonlyArray<readonly [keyof Contact, string]> = [
  ["phones", "Phone Number"],
  ["emails", "Email Address"],
  ["addresses", "Address"],
  ["socials", "Social URL"],
  ["education", "Education"],
  ["experience", "Job / Experience"],
  ["skills", "Skills"],
  ["bankDetails", "Bank Account"],
  ["relationshipContacts", "Relationships"],
  ["activities", "Activities"],
  ["attachments", "Attachments"],
  ["customFields", "Custom fields"],
];
const CASE_INSENSITIVE = new Set<keyof Contact>(["gender", "whatsappStatus"]);
/**
 * Bookkeeping keys on collection items: not something the user typed. `sortOrder` is stored
 * per row but the export does not carry it (order is already ignored by the sort below).
 */
const IGNORED_ITEM_KEYS = new Set([
  "id",
  "sortOrder",
  "_localId",
  "createdAt",
  "updatedAt",
  "inferred",
  "inferredFromContactId",
  "inferenceDepth",
]);

/** Order-, id- and blank-insensitive form of a value, so only real edits compare unequal. */
function canonical(value: unknown): unknown {
  if (value === null || value === undefined || value === false) return undefined;
  if (typeof value === "string") return value.trim() || undefined;
  if (Array.isArray(value)) {
    const items = value.map(canonical).filter((item) => item !== undefined);
    return items.length > 0 ? items.map((item) => JSON.stringify(item)).sort() : undefined;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([key]) => !IGNORED_ITEM_KEYS.has(key))
      .map(([key, item]) => [key, canonical(item)] as const)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }
  return String(value);
}

function scalarKey(field: keyof Contact, value: unknown): string {
  const text = JSON.stringify(canonical(value) ?? "");
  return CASE_INSENSITIVE.has(field) ? text.toLowerCase() : text;
}

/** Derived relationships are recomputed by the server; only typed links are compared. */
function collectionValue(contact: Contact, field: keyof Contact): unknown {
  if (field !== "relationshipContacts") return contact[field];
  return (contact.relationshipContacts ?? []).filter((item) => !item.inferred);
}

/**
 * Labels of the fields that would differ if `next` (the record an import would write) replaced
 * `saved`. Empty when the import row describes the saved contact exactly.
 */
export function diffContactImportFields(saved: Contact, next: Contact): string[] {
  const changed: string[] = [];
  for (const [field, label] of SCALAR_FIELDS) {
    if (scalarKey(field, saved[field]) !== scalarKey(field, next[field])) changed.push(label);
  }
  // System tags (Student, Faculty, …) are a read-only projection the import cannot change, and
  // the saved read shape lists them among `tags` while the write pipeline strips them.
  const systemTagNames = new Set((saved.systemTags ?? []).map((tag) => tag.name.toLowerCase()));
  const tagKey = (contact: Contact) =>
    getContactTags(contact)
      .map((tag) => tag.toLowerCase())
      .filter((tag) => !systemTagNames.has(tag))
      .sort()
      .join("|");
  if (tagKey(saved) !== tagKey(next)) changed.push("Tag");
  for (const [field, label] of COLLECTION_FIELDS) {
    const before = JSON.stringify(canonical(collectionValue(saved, field)) ?? null);
    const after = JSON.stringify(canonical(collectionValue(next, field)) ?? null);
    if (before !== after) changed.push(label);
  }
  return changed;
}
