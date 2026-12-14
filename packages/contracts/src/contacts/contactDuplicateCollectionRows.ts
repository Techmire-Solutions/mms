import type { AppTranslationKey } from "../i18n/appTranslations.js";
import type { Contact } from "./contactTypes.js";

/** Joins row fields into a signature; a symbol no typed value contains. */
const FIELD_SEPARATOR = "\u241F";

/** A later row whose details exactly repeat an earlier row of the same collection. */
export interface DuplicateCollectionRow {
  tabId: string;
  /** Index of the repeated (later) row; the first occurrence is kept. */
  index: number;
  fieldId: string;
  /** `contacts.validation.item*` label for "{label} must be unique". */
  itemKey: AppTranslationKey;
}

type RowSignature = (row: Record<string, unknown>) => string;

function text(value: unknown): string {
  if (value == null || typeof value === "object") return "";
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

function digits(value: unknown): string {
  return text(value).replace(/\D/g, "");
}

function socialUrl(value: unknown): string {
  return text(value)
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[/?#]+$/, "");
}

function joined(row: Record<string, unknown>, keys: readonly string[]): string {
  return keys.map((key) => text(row[key])).join(FIELD_SEPARATOR);
}

interface CollectionRule {
  key: keyof Contact;
  tabId: string;
  fieldId: string;
  itemKey: AppTranslationKey;
  signature: RowSignature;
}

const RULES: readonly CollectionRule[] = [
  {
    key: "phones",
    tabId: "phones",
    fieldId: "number",
    itemKey: "contacts.validation.itemPhone",
    // Subscriber digits without the trunk zero, per dial code.
    signature: (row) => `${digits(row.countryCode)}:${digits(row.number).replace(/^0+/, "")}`,
  },
  {
    key: "emails",
    tabId: "emails",
    fieldId: "address",
    itemKey: "contacts.validation.itemEmail",
    signature: (row) => text(row.address),
  },
  {
    key: "addresses",
    tabId: "addresses",
    fieldId: "line1",
    itemKey: "contacts.validation.itemAddress",
    signature: (row) => joined(row, ["line1", "city", "state", "country"]),
  },
  {
    key: "socials",
    tabId: "socials",
    fieldId: "url",
    itemKey: "contacts.validation.itemSocial",
    signature: (row) => `${text(row.platform)}:${socialUrl(row.url)}`,
  },
  {
    key: "education",
    tabId: "education",
    fieldId: "institution",
    itemKey: "contacts.validation.itemEducation",
    signature: (row) => joined(row, ["degree", "institution", "fieldOfStudy", "year", "grade"]),
  },
  {
    key: "experience",
    tabId: "experience",
    fieldId: "title",
    itemKey: "contacts.validation.itemExperience",
    signature: (row) =>
      joined(row, ["title", "organization", "location", "startDate", "endDate", "isCurrent"]),
  },
  {
    key: "skills",
    tabId: "skills",
    fieldId: "name",
    itemKey: "contacts.validation.itemSkill",
    signature: (row) => joined(row, ["name", "category"]),
  },
  {
    key: "bankDetails",
    tabId: "bankDetails",
    fieldId: "accountNumber",
    itemKey: "contacts.validation.itemBankDetail",
    signature: (row) =>
      `${text(row.bankName)}:${digits(row.accountNumber) || text(row.accountNumber)}`,
  },
  {
    key: "relationshipContacts",
    tabId: "relationship",
    fieldId: "name",
    itemKey: "contacts.validation.itemRelationship",
    signature: (row) =>
      row.contactId != null && row.contactId !== ""
        ? `id:${text(row.contactId)}:${text(row.relationship)}`
        : joined(row, ["name", "relationship"]),
  },
];

/**
 * Finds rows that exactly repeat an earlier row in the same contact collection
 * (case, spacing and URL scheme insensitive). Blank rows are ignored — they are
 * stripped before save.
 */
export function findDuplicateContactCollectionRows(
  contact: Partial<Contact>,
): DuplicateCollectionRow[] {
  const duplicates: DuplicateCollectionRow[] = [];
  for (const rule of RULES) {
    const rows = contact[rule.key];
    if (!Array.isArray(rows)) continue;
    const seen = new Set<string>();
    rows.forEach((row: unknown, index) => {
      if (!row || typeof row !== "object") return;
      const signature = rule.signature(row as Record<string, unknown>);
      if (!signature.replaceAll(FIELD_SEPARATOR, "").replaceAll(":", "").replace(/^id/, "")) return;
      if (seen.has(signature)) {
        duplicates.push({
          tabId: rule.tabId,
          index,
          fieldId: rule.fieldId,
          itemKey: rule.itemKey,
        });
      } else {
        seen.add(signature);
      }
    });
  }
  return duplicates;
}
