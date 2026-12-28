import {
  CONTACT_LIST_TAB_PROPERTIES,
  cleanContactDraft,
  type Contact,
  type FieldDefinition,
} from "@mms/contracts";

const BASIC_TAB = "basic";

export interface ContactRequiredProgress {
  filled: number;
  total: number;
  /** 0-100, whole number; 0 when nothing is required. */
  percent: number;
}

export interface ContactRequiredProgressOptions {
  contactDraft: Partial<Contact>;
  basicFields?: FieldDefinition[];
  enabledTabIds: ReadonlySet<string>;
  /** Tabs that need at least one entry before a contact can be saved. */
  requiredTabIds?: ReadonlySet<string>;
  isTabFieldEnabled: (tabId: string, fieldId: string) => boolean;
  isTabFieldRequired: (tabId: string, fieldId: string) => boolean;
}

function isFilled(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * How many of the fields this madrasa requires are filled in, using the same cleaned draft
 * that Save validates, so a blank phone row does not count as a phone.
 */
export function computeContactRequiredProgress({
  contactDraft,
  basicFields = [],
  enabledTabIds,
  requiredTabIds = new Set<string>(),
  isTabFieldEnabled,
  isTabFieldRequired,
}: ContactRequiredProgressOptions): ContactRequiredProgress {
  const cleaned = cleanContactDraft(contactDraft) as Record<string, unknown>;
  // First name is always required, even when Setup lists no field definitions.
  const basicKeys = new Set(["firstName", ...basicFields.map((field) => field.key)]);
  const requiredValues = [...basicKeys]
    .filter(
      (key) =>
        isTabFieldEnabled(BASIC_TAB, key) &&
        (key === "firstName" || isTabFieldRequired(BASIC_TAB, key)),
    )
    .map((key) => cleaned[key]);

  for (const tabId of requiredTabIds) {
    if (tabId === BASIC_TAB || !enabledTabIds.has(tabId)) continue;
    requiredValues.push(cleaned[CONTACT_LIST_TAB_PROPERTIES[tabId] ?? tabId]);
  }

  const total = requiredValues.length;
  const filled = requiredValues.filter(isFilled).length;
  return { filled, total, percent: total === 0 ? 0 : Math.round((filled / total) * 100) };
}
