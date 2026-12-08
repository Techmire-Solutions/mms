import type { ModuleCustomField, SystemUser } from "@mms/contracts";

/** One Setup custom-field scalar, keyed by field id on the wire. */
export type UserCustomFieldValue = string | number | boolean | null;

/** Custom-field values a workspace user may carry (flat, as hydrated). */
export type UserCustomFieldSource = Partial<Record<string, unknown>> & Pick<SystemUser, "id">;

function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

/**
 * Builds the `customFields` map sent with a user create/update.
 *
 * Rules (each one is a bug that used to exist):
 * - Only fields the form RENDERS are considered — a field switched off in Setup
 *   keeps whatever it stores.
 * - Untouched + never stored ⇒ omitted. An untouched registry default must not be
 *   invented on an unrelated save.
 * - Cleared to empty ⇒ `null`, the contract's explicit "remove this value".
 *   Sending `""` stored an empty string instead of clearing the key.
 * - Booleans and numbers stay typed; `String(false)` used to persist the text "".
 */
export function buildUserCustomFieldPayload(input: {
  customFields: readonly ModuleCustomField[];
  values: Record<string, unknown>;
  stored: UserCustomFieldSource;
  dirtyFields: Record<string, unknown>;
  now?: Date;
}): Record<string, UserCustomFieldValue> {
  const { customFields, values, stored, dirtyFields } = input;
  const payload: Record<string, UserCustomFieldValue> = {};

  for (const field of customFields) {
    if (field.showInForm === false) continue;

    const decoded = decodeStoredCustomValue(stored[field.id], field);
    const storedValue = stored[field.id];
    const wasStored = isPresent(storedValue) && decoded !== "";
    const rawFormValue = values[field.id];
    const touched = dirtyFields[field.id] === true;

    if (typeof rawFormValue === "boolean") {
      payload[field.id] = rawFormValue;
      continue;
    }
    if (typeof rawFormValue === "number") {
      payload[field.id] = rawFormValue;
      continue;
    }
    const text = rawFormValue === undefined || rawFormValue === null ? "" : String(rawFormValue);
    if (!touched) {
      // Preserve the stored representation when the admin did not touch the field.
      if (wasStored) payload[field.id] = storedValue as UserCustomFieldValue;
      continue;
    }
    payload[field.id] = text.trim() ? text : null;
  }

  return payload;
}

/**
 * Normalizes a stored custom value for form display: booleans become the
 * `"true"`/`"false"` strings the shared registry control round-trips.
 */
export function decodeStoredCustomValue(
  value: unknown,
  field?: Pick<ModuleCustomField, "type">,
): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "boolean") {
    return field?.type === "boolean" ? String(value) : value ? "true" : "false";
  }
  if (typeof value === "number") return String(value);
  return String(value);
}

/**
 * Form defaults for the edit modal's custom fields.
 *
 * Booleans/numbers keep their type: the shared registry control stringifies raw
 * values, so `false`/`0` would otherwise be stored as the text "" / "0".
 */
export function buildCustomFieldDefaults(
  customFields: readonly ModuleCustomField[],
  user: UserCustomFieldSource,
): Record<string, string | number | boolean> {
  const defaults: Record<string, string | number | boolean> = {};
  for (const field of customFields) {
    const stored = user[field.id];
    if (typeof stored === "boolean" || typeof stored === "number") {
      defaults[field.id] = stored;
      continue;
    }
    defaults[field.id] = decodeStoredCustomValue(stored, field) || (field.defaultValue ?? "");
  }
  return defaults;
}
