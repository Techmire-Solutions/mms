import type { Contact } from "@mms/contracts";

/**
 * Row key the client import sets to the columns that are in the file but blank on that row.
 * Blank cells never reach the row itself, so this is how "emptied" differs from "not in file".
 */
export const IMPORT_CLEARED_FIELDS_KEY = "_clearedFields";

/** Max keys read from one row (the Contacts export has under 100 columns). */
const MAX_CLEARED_KEYS = 200;

interface ClearRule {
  /** Every one of these file columns must be blank for the field to count as emptied. */
  columns: readonly string[];
  /** Export column label, matching `diffContactImportFields`. */
  label: string;
  /** What the saved contact holds once the field is emptied. */
  cleared: Partial<Contact>;
}

/**
 * Fields an import may empty. Required identity fields (Full Name, First Name, Gender) are never
 * emptied by a blank cell.
 */
const CLEAR_RULES: readonly ClearRule[] = [
  { columns: ["lastName"], label: "Last Name", cleared: { lastName: "" } },
  { columns: ["fatherName"], label: "Father Name", cleared: { fatherName: "" } },
  { columns: ["dob"], label: "Date of Birth", cleared: { dob: "" } },
  { columns: ["cnic"], label: "CNIC / National ID", cleared: { cnic: "" } },
  { columns: ["isSyed"], label: "Is Syed", cleared: { isSyed: false } },
  { columns: ["avatar"], label: "Avatar URL", cleared: { avatar: null } },
  { columns: ["notes"], label: "Notes", cleared: { notes: "" } },
  { columns: ["aiSummary"], label: "AI Summary", cleared: { aiSummary: "" } },
  { columns: ["tag"], label: "Tag", cleared: { tag: "", tags: [] } },
  { columns: ["phone"], label: "Phone Number", cleared: { phone: "", phones: [] } },
  { columns: ["email"], label: "Email Address", cleared: { email: "", emails: [] } },
  {
    columns: ["line1", "city", "state", "country"],
    label: "Address",
    cleared: { line1: "", city: "", state: "", country: "", addresses: [] },
  },
  { columns: ["socialUrl"], label: "Social URL", cleared: { socials: [] } },
  {
    columns: ["education_institution", "education_degree"],
    label: "Education",
    cleared: { education: [] },
  },
  {
    columns: ["experience_title", "experience_organization"],
    label: "Job / Experience",
    cleared: { experience: [] },
  },
  { columns: ["skills_name"], label: "Skills", cleared: { skills: [] } },
  {
    columns: ["bank_name", "bank_accountTitle", "bank_accountNumber"],
    label: "Bank Account",
    cleared: { bankDetails: [] },
  },
  {
    columns: ["relationship_contact", "relationship_type"],
    label: "Relationships",
    cleared: { relationshipContacts: [] },
  },
];

/** Removes the client's blank-column list from an import row and returns it. */
export function takeImportClearedFields(record: Record<string, unknown>): string[] {
  const raw = record[IMPORT_CLEARED_FIELDS_KEY];
  delete record[IMPORT_CLEARED_FIELDS_KEY];
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((key): key is string => typeof key === "string" && key.length <= 64)
    .slice(0, MAX_CLEARED_KEYS);
}

/**
 * Applies the fields a row's blank cells empty, and returns their labels. A field is emptied
 * only when every column it is built from is blank, and never when the row also sets it.
 */
export function applyImportClearedFields(
  row: Contact,
  blankColumns: readonly string[],
): { row: Contact; labels: Set<string> } {
  const blank = new Set(blankColumns);
  const labels = new Set<string>();
  if (blank.size === 0) return { row, labels };
  let next: Contact = row;
  for (const rule of CLEAR_RULES) {
    if (!rule.columns.every((column) => blank.has(column))) continue;
    const alreadySet = Object.keys(rule.cleared).some((key) => {
      const value = row[key];
      return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== "";
    });
    if (alreadySet) continue;
    next = { ...next, ...rule.cleared };
    labels.add(rule.label);
  }
  return { row: next, labels };
}

/** Marks changed fields the file emptied, so the review reads "CNIC / National ID (emptied)". */
export function labelEmptiedChanges(changes: string[], emptied: Set<string>): string[] {
  return changes.map((label) => (emptied.has(label) ? `${label} (emptied)` : label));
}
