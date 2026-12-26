import { CONTACT_LIST_TAB_PROPERTIES } from "./contactDynamicValidation.js";
import { isContactCustomCollectionTab } from "./contactEnabledTabs.js";
import type { Contact, FieldDefinition } from "./contactTypes.js";

const OPTION_FIELD_TYPES: ReadonlySet<FieldDefinition["type"]> = new Set([
  "select",
  "single_select",
  "multiselect",
  "multi_select",
]);

function rowsForTab(contact: Contact, tabId: string): Array<Record<string, unknown>> {
  const record = contact as unknown as Record<string, unknown>;
  const property =
    CONTACT_LIST_TAB_PROPERTIES[tabId] ?? (isContactCustomCollectionTab(tabId) ? tabId : null);
  if (!property) return [record];
  const rows = record[property];
  return Array.isArray(rows) ? rows.filter((row) => row && typeof row === "object") : [];
}

/**
 * Adds the list values already stored on `savedContacts` to the allowed options, so an older or
 * imported value Setup does not list never makes an existing contact unsavable. Values that are
 * not on the saved contact are still held to the configured lists.
 *
 * @param fields - Field definitions per form tab (not modified).
 * @param savedContacts - The stored contact being edited; both contacts for a merge.
 */
export function withSavedContactOptions(
  fields: Record<string, FieldDefinition[]>,
  savedContacts: readonly (Contact | null | undefined)[],
): Record<string, FieldDefinition[]> {
  const saved = savedContacts.filter((contact): contact is Contact => Boolean(contact));
  if (saved.length === 0) return fields;
  return Object.fromEntries(
    Object.entries(fields).map(([tabId, tabFields]) => {
      const rows = saved.flatMap((contact) => rowsForTab(contact, tabId));
      return [tabId, tabFields.map((field) => withStoredValues(field, rows))];
    }),
  );
}

function withStoredValues(
  field: FieldDefinition,
  rows: ReadonlyArray<Record<string, unknown>>,
): FieldDefinition {
  if (!field.options?.length || !OPTION_FIELD_TYPES.has(field.type)) return field;
  const known = new Set(field.options.map((option) => option.trim().toLowerCase()));
  const extra: string[] = [];
  for (const value of rows.flatMap((row) => row[field.key])) {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (!trimmed || known.has(trimmed.toLowerCase())) continue;
    known.add(trimmed.toLowerCase());
    extra.push(trimmed);
  }
  return extra.length > 0 ? { ...field, options: [...field.options, ...extra] } : field;
}
