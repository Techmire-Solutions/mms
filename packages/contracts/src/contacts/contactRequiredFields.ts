/**
 * @file contactRequiredFields.ts
 * @description Contacts Setup "Required fields": what each workspace insists on before a contact
 * can be saved. Scalar flags live on `fields.basic[n].required` and "at least one" list checks on
 * `requiredTabs`; the form, the API and the import all enforce them through
 * `buildDynamicContactSchema`.
 */
import type { FieldConfig, FieldDefinition } from "./contactFieldSchemaTypes.js";
import { isContactLockedField, resolveContactEnabledTabIds } from "./contactEnabledTabs.js";
import { withLaterContactFields } from "./contactFieldSeed.js";
import { DEFAULT_ENABLED_TABS, DEFAULT_REQUIRED_TABS } from "./contactPreferenceDefaults.js";
import { DEFAULT_FORM_TABS } from "./contactTabRegistry.js";

const BASIC_TAB = "basic";

/**
 * Basic fields Setup can require. Photo, "Is Syed" (a yes/no answer cannot be missing) and tags
 * are left out on purpose, as are tenant-defined fields, which contacts do not store.
 */
const REQUIRABLE_BASIC_FIELD_KEYS: ReadonlySet<string> = new Set([
  "firstName",
  "lastName",
  "fatherName",
  "gender",
  "dob",
  "cnic",
]);

/** List tabs Setup can require at least one entry of. */
const REQUIRABLE_LIST_TABS = ["phones", "emails", "addresses"] as const;

/** One row of the Setup "Required fields" list. */
export interface ContactRequirableField {
  /** `basic:<fieldKey>` for a single field, or the tab id for an "at least one entry" check. */
  id: string;
  label: string;
  labelKey?: string;
  required: boolean;
  /** Always required; Setup shows it but cannot switch it off. */
  locked: boolean;
  /** True when the check is "at least one entry" rather than a single value. */
  isList: boolean;
}

/** The saved configuration, or the built-in contact form when the workspace never saved one. */
export function buildContactRequiredFieldsBase(
  config: Partial<FieldConfig> | null | undefined,
): FieldConfig {
  return {
    ...config,
    // 1 is what an open form submits while nothing is saved, so the first save does not reject it.
    version: config?.version ?? 1,
    enabledTabs: config?.enabledTabs ?? [...DEFAULT_ENABLED_TABS],
    requiredTabs: config?.requiredTabs ?? [...DEFAULT_REQUIRED_TABS],
    fields: withLaterContactFields(config?.fields),
  };
}

/** Enabled contact fields whose required flag Setup can show, in form order. */
export function listContactRequirableFields(config: FieldConfig): ContactRequirableField[] {
  const basicRows = (config.fields[BASIC_TAB] ?? [])
    .filter((field) => field.enabled !== false && REQUIRABLE_BASIC_FIELD_KEYS.has(field.key))
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
    .map((field): ContactRequirableField => {
      const locked = isContactLockedField(BASIC_TAB, field.key);
      return {
        id: `${BASIC_TAB}:${field.key}`,
        label: field.label,
        ...(field.labelKey ? { labelKey: field.labelKey } : {}),
        required: locked || Boolean(field.required),
        locked,
        isList: false,
      };
    });

  // Role permissions hide a tab from some viewers; Setup lists every tab the workspace uses.
  const formTabs = config.formTabs?.map(({ permissions: _permissions, ...tab }) => tab);
  const enabledTabs = resolveContactEnabledTabIds({ ...config, formTabs }, "");
  const listRows = REQUIRABLE_LIST_TABS.filter((tabId) => enabledTabs.has(tabId)).map(
    (tabId): ContactRequirableField => {
      const tab =
        config.formTabs?.find((candidate) => candidate.key === tabId) ??
        DEFAULT_FORM_TABS.find((candidate) => candidate.key === tabId);
      return {
        id: tabId,
        label: tab?.label ?? tabId,
        ...(tab?.labelKey ? { labelKey: tab.labelKey } : {}),
        required: config.requiredTabs.includes(tabId),
        locked: false,
        isList: true,
      };
    },
  );
  return [...basicRows, ...listRows];
}

function mapBasicFields(
  config: FieldConfig,
  update: (field: FieldDefinition) => FieldDefinition,
): FieldConfig {
  return {
    ...config,
    fields: { ...config.fields, [BASIC_TAB]: (config.fields[BASIC_TAB] ?? []).map(update) },
  };
}

/** Returns a copy of `config` with one row's required flag set; locked or unknown ids are ignored. */
export function setContactFieldRequired(
  config: FieldConfig,
  id: string,
  required: boolean,
): FieldConfig {
  const row = listContactRequirableFields(config).find((candidate) => candidate.id === id);
  if (!row || row.locked) return config;
  if (row.isList) {
    const others = config.requiredTabs.filter((tabId) => tabId !== id);
    return { ...config, requiredTabs: required ? [...others, id] : others };
  }
  const fieldKey = id.slice(BASIC_TAB.length + 1);
  return mapBasicFields(config, (field) =>
    field.key === fieldKey ? { ...field, required } : field,
  );
}

/**
 * Copy of `config` that still checks formats but requires only the locked fields. For contacts the
 * system creates from another record (an approved application, its guardian), where nobody is
 * present to type the missing values.
 */
export function withoutContactRequiredFields(config: FieldConfig): FieldConfig {
  return {
    ...mapBasicFields(config, (field) => ({
      ...field,
      required: isContactLockedField(BASIC_TAB, field.key),
    })),
    requiredTabs: [],
  };
}
