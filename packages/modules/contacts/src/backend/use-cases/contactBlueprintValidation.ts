import crypto from "node:crypto";
import type { z } from "zod";
import {
  buildDynamicContactSchema,
  collectContactWriteExtraFieldKeys,
  CLIENT_SOFT_DELETE_KEYS,
  CONTACT_WRITE_SYSTEM_KEYS,
  formatZodIssues,
  overlayLookupOptionsOnFields,
  resolveContactEnabledTabIds,
  verifyBlueprintVersion,
  withoutContactRequiredFields,
  withSavedContactOptions,
  type Contact,
  type FieldConfig,
  type ValidationError as ContactValidationIssue,
} from "@mms/contracts";
import { ValidationError as HttpValidationError } from "@mms/be-core/http/errors";
import { loadContactFieldConfig } from "./contactConfigService.js";
import { loadContactLookupsMap } from "./contactLookupsService.js";
import { foldContactScalarItems } from "./contactScalarItems.js";
import { ensureContactValidationMessages } from "./contactValidationMessages.js";

// Cache compiled schemas by tenant, language, and active blueprint fingerprint (bounded to 100 entries).
const SCHEMA_CACHE_MAX_ENTRIES = 100;
const schemaCache = new Map<string, z.ZodTypeAny>();

/**
 * Rejected contact write, carrying field/tab-level issues.
 *
 * Extends the HTTP `ValidationError` so the write-route formatters answer 400
 * (never 500): `formatContactWriteError` serializes `.errors` when present.
 */
export class ContactBlueprintValidationError extends HttpValidationError {
  readonly code = "blueprint_validation" as const;
  readonly errors: ContactValidationIssue[];

  constructor(message: string, errors: ContactValidationIssue[] = []) {
    super(message);
    this.name = "ContactBlueprintValidationError";
    this.errors = errors;
  }
}

export interface ValidateContactDynamicOptions {
  language?: string;
  viewerRole?: string;
  /**
   * Preloaded tenant configuration. Write use cases already loaded the write
   * context, so passing it here keeps a save at one config read instead of two.
   */
  fieldConfig?: FieldConfig | null;
  /** Check formats but not the workspace's required fields (first name stays mandatory). */
  allowMissingRequired?: boolean;
  /** Stored contact(s) this write is based on; list values they already hold stay acceptable. */
  savedContacts?: readonly (Contact | null | undefined)[];
}

/**
 * Flat `phone` / `email` / address values (student import, admissions) are stored as list rows by
 * `prepareContactRecord`; count them as rows here so "at least one phone" is not a false alarm.
 */
function withScalarItems(record: unknown): unknown {
  if (!record || typeof record !== "object" || Array.isArray(record)) return record;
  const folded = foldContactScalarItems(record as Contact);
  const phone = typeof folded.phone === "string" ? folded.phone.trim() : "";
  if (Array.isArray(folded.phones) || !phone) return folded;
  return { ...folded, phones: [{ number: phone }] };
}

function getBlueprintCacheKey(
  tenant: string,
  fieldConfig: unknown,
  language: string,
  viewerRole?: string,
): string {
  const fingerprint = crypto.hash("sha256", JSON.stringify(fieldConfig), "hex");
  return `${tenant}:${language}:${fingerprint}:${viewerRole || ""}`;
}

function blueprintMismatchError(
  submittedBlueprintId: unknown,
  currentVersion: string | number,
): ContactBlueprintValidationError {
  const message = `Blueprint version mismatch. Expected version ${currentVersion}, got ${submittedBlueprintId}. Please reload the form.`;
  return new ContactBlueprintValidationError(message, [
    { fieldId: "_blueprintId", tabId: "basic", message },
  ]);
}

function toBlueprintValidationError(
  error: z.ZodError,
  submitted: unknown,
  fields: FieldConfig["fields"],
  language: string,
): ContactBlueprintValidationError {
  const issues = formatZodIssues(error, submitted, fields, language);
  const message = issues.map((issue) => issue.message).join("; ") || "Invalid contact";
  return new ContactBlueprintValidationError(message, issues);
}

/**
 * Validates one or more contact records against the current tenant's dynamic field blueprint.
 *
 * Server authority for Setup: required tabs, per-field required/type rules, and the
 * optional blueprint-version lock (`_blueprintId`) are enforced here, not only in the form.
 *
 * @param tenant - The workspace subdomain/tenant.
 * @param contact - The contact record or array of contact records to validate.
 * @param languageOrOptions - Language code, or options carrying a preloaded field config.
 * @throws {ContactBlueprintValidationError} if validation fails.
 */
export async function validateContactDynamic(
  tenant: string,
  contact: unknown,
  languageOrOptions: string | ValidateContactDynamicOptions = "en",
  viewerRoleArg?: string,
): Promise<void> {
  const options: ValidateContactDynamicOptions =
    typeof languageOrOptions === "string"
      ? { language: languageOrOptions, viewerRole: viewerRoleArg }
      : languageOrOptions;
  const language = options.language ?? "en";
  const viewerRole = options.viewerRole;
  const fieldConfig =
    options.fieldConfig !== undefined ? options.fieldConfig : await loadContactFieldConfig();
  if (!fieldConfig) {
    return; // No config, nothing to validate.
  }

  // Version Lock check (Rule 16.3 / CS-6)
  let submittedBlueprintId: unknown;
  if (contact && typeof contact === "object" && !Array.isArray(contact)) {
    submittedBlueprintId = (contact as Record<string, unknown>)._blueprintId;
  }
  try {
    verifyBlueprintVersion(submittedBlueprintId, fieldConfig.version);
  } catch {
    throw blueprintMismatchError(submittedBlueprintId, fieldConfig.version ?? 1);
  }

  await ensureContactValidationMessages(language);
  const lookups = await loadContactLookupsMap().catch(() => null);
  const overlaidFields = withSavedContactOptions(
    overlayLookupOptionsOnFields(fieldConfig.fields, lookups),
    options.savedContacts ?? [],
  );
  const overlaidConfig: FieldConfig = { ...fieldConfig, fields: overlaidFields };
  const effectiveConfig = options.allowMissingRequired
    ? withoutContactRequiredFields(overlaidConfig)
    : overlaidConfig;

  const cacheKey = getBlueprintCacheKey(tenant, effectiveConfig, language, viewerRole);
  let schema = schemaCache.get(cacheKey);

  if (!schema) {
    const enabledTabIds = resolveContactEnabledTabIds(effectiveConfig, viewerRole || "");
    const requiredTabIds = new Set(effectiveConfig.requiredTabs || []);
    const fields = effectiveConfig.fields || {};

    schema = buildDynamicContactSchema(
      effectiveConfig,
      enabledTabIds,
      requiredTabIds,
      fields,
      language,
      viewerRole,
    );
    if (schemaCache.size >= SCHEMA_CACHE_MAX_ENTRIES) {
      const firstKey = schemaCache.keys().next().value;
      if (firstKey) schemaCache.delete(firstKey);
    }
    schemaCache.set(cacheKey, schema);
  }

  // Strict allowlist (system keys ∪ Setup custom keys): unknown top-level keys are
  // rejected here rather than accepted-and-dropped by the repository projection
  // (`mms-fields` §4). The dynamic schema above remains the per-field authority
  // (including required-field checks), so this is a key check only — it must not
  // re-impose the write schema's own required fields.
  const allowedKeys = new Set<string>([
    ...CONTACT_WRITE_SYSTEM_KEYS,
    // An edit is validated merged onto the stored record, which carries these server-owned
    // stamps. Callers strip them from client input before the merge.
    ...CLIENT_SOFT_DELETE_KEYS,
    ...collectContactWriteExtraFieldKeys(fieldConfig),
  ]);

  const records = Array.isArray(contact) ? contact : [contact];
  for (const record of records) {
    const parsed = schema.safeParse(withScalarItems(record));
    if (!parsed.success) {
      throw toBlueprintValidationError(parsed.error, record, fieldConfig.fields || {}, language);
    }
    if (record && typeof record === "object" && !Array.isArray(record)) {
      const unknownKeys = Object.keys(record).filter((key) => !allowedKeys.has(key));
      if (unknownKeys.length > 0) {
        throw new ContactBlueprintValidationError(
          `Unknown field(s): ${unknownKeys.join(", ")}`,
          unknownKeys.map((fieldId) => ({
            fieldId,
            tabId: "basic",
            message: `Unknown field: ${fieldId}`,
          })),
        );
      }
    }
  }
}
