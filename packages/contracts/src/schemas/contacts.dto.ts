import { z } from "zod";
import { deepSanitizeStrings } from "./sanitize.js";
import type { FieldConfig } from "../contacts/contactTypes.js";
import { isContactCustomCollectionTab } from "../contacts/contactEnabledTabs.js";
import { stripContactClientSoftDeleteFields } from "../contacts/contactSoftDelete.js";
import { stripClientAuditFields } from "../contacts/contactWriteSanitize.js";
import { hydrateContactRelationshipFields } from "../contacts/contactRelationshipHydrate.js";
import { sanitizeContactMergeBody } from "../contacts/contactMergeSanitizer.js";
import { contactSystemTagSchema } from "../contacts/contactSystemTags.js";
import { isValidDobIsoDate } from "../core/ageUtils.js";
import {
  activitySchema,
  attachmentSchema,
  addressSchema,
  contactEducationSchema,
  contactExperienceSchema,
  contactSkillSchema,
  contactBankDetailSchema,
  emailAddressSchema,
  mergePhoneNumberSchema,
  phoneNumberSchema,
  relationshipContactSchema,
  relationshipSchema,
  socialLinkSchema,
  whatsappStatusOptionalSchema,
} from "../contacts/contactNestedSchemas.js";

const LIST_TAB_WRITE_KEYS: Record<string, string> = {
  phones: "phones",
  emails: "emails",
  addresses: "addresses",
  socials: "socials",
  education: "education",
  experience: "experience",
  skills: "skills",
  bankDetails: "bankDetails",
  relationship: "relationshipContacts",
};

/**
 * Top-level keys always accepted on contact writes (system person model + scalar mirrors).
 * Soft-delete keys are intentionally omitted — stripped before validation.
 */
export const CONTACT_WRITE_SYSTEM_KEYS = [
  "id",
  "_blueprintId",
  "firstName",
  "lastName",
  "fatherName",
  "name",
  "gender",
  "dob",
  "cnic",
  "isSyed",
  "tag",
  "tags",
  // Read-only projection accepted then stripped by prepareContactRecord.
  "systemTags",
  "avatar",
  "notes",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
  "whatsappStatus",
  "lastCheckedAt",
  "phones",
  "emails",
  "addresses",
  "socials",
  "education",
  "experience",
  "skills",
  "bankDetails",
  "relationshipContacts",
  "emergencyContacts",
  "relationships",
  "activities",
  "attachments",
  "phone",
  "email",
  "line1",
  "address",
  "city",
  "state",
  "country",
  "aiSummary",
] as const;

const CONTACT_WRITE_SYSTEM_KEY_SET = new Set<string>(CONTACT_WRITE_SYSTEM_KEYS);

/** Enabled Setup custom field / custom-collection keys beyond the system person model. */
export function collectContactWriteExtraFieldKeys(
  fieldConfig: FieldConfig | null | undefined,
): string[] {
  if (!fieldConfig?.fields) return [];
  const keys = new Set<string>();

  for (const [tabId, fields] of Object.entries(fieldConfig.fields)) {
    const listProp = LIST_TAB_WRITE_KEYS[tabId];
    if (listProp || isContactCustomCollectionTab(tabId)) {
      const propertyKey = listProp ?? tabId;
      if (!CONTACT_WRITE_SYSTEM_KEY_SET.has(propertyKey)) {
        keys.add(propertyKey);
      }
      continue;
    }
    for (const field of fields ?? []) {
      if (!field?.key || field.enabled === false) continue;
      if (!CONTACT_WRITE_SYSTEM_KEY_SET.has(field.key)) {
        keys.add(field.key);
      }
    }
  }

  return [...keys];
}

const contactWriteRawObjectSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  _blueprintId: z.union([z.string(), z.number()]).optional(),
  firstName: z.string().min(1),
  lastName: z.string().optional(),
  fatherName: z.string().max(150).optional(),
  name: z.string().optional(),
  gender: z.string().optional(),
  dob: z
    .string()
    .refine((val) => !val || isValidDobIsoDate(val), {
      message: "Invalid date of birth",
    })
    .optional(),
  cnic: z.string().optional(),
  isSyed: z.boolean().optional(),
  tag: z.string().optional(),
  tags: z.array(z.string()).optional(),
  // Read-only projection accepted then stripped by prepareContactRecord.
  systemTags: z.array(contactSystemTagSchema).optional(),
  avatar: z.string().nullable().optional(),
  notes: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  createdBy: z.string().optional(),
  updatedBy: z.string().optional(),
  whatsappStatus: whatsappStatusOptionalSchema,
  lastCheckedAt: z.string().nullable().optional(),
  phones: z.array(phoneNumberSchema).optional(),
  emails: z.array(emailAddressSchema).optional(),
  addresses: z.array(addressSchema).optional(),
  socials: z.array(socialLinkSchema).optional(),
  education: z.array(contactEducationSchema).optional(),
  experience: z.array(contactExperienceSchema).optional(),
  skills: z.array(contactSkillSchema).optional(),
  bankDetails: z.array(contactBankDetailSchema).optional(),
  relationshipContacts: z.array(relationshipContactSchema).optional(),
  emergencyContacts: z.array(relationshipContactSchema).optional(),
  relationships: z.array(relationshipSchema).optional(),
  activities: z.array(activitySchema).optional(),
  attachments: z.array(attachmentSchema).optional(),
  aiSummary: z.string().optional(),
  // Scalar mirrors (legacy compat + write payloads derived from collections)
  phone: z.string().optional(),
  email: z.string().optional(),
  line1: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
});

const contactWriteBaseObjectSchema = contactWriteRawObjectSchema.strict();
const contactMergeRawObjectSchema = contactWriteRawObjectSchema.extend({
  phones: z.array(mergePhoneNumberSchema).optional(),
});
const contactMergeBaseObjectSchema = contactMergeRawObjectSchema.strict();

function preprocessContactWriteRecord(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const stripped = stripClientAuditFields(
    stripContactClientSoftDeleteFields(raw as Record<string, unknown>),
  );
  const hydrated = hydrateContactRelationshipFields(stripped);
  return deepSanitizeStrings(hydrated);
}

function buildStrictContactSchema(
  baseSchema: typeof contactWriteBaseObjectSchema | typeof contactMergeBaseObjectSchema,
  extraFieldKeys: string[],
): z.ZodTypeAny {
  const extras = [...new Set(extraFieldKeys.map((key) => key.trim()).filter(Boolean))].filter(
    (key) => !CONTACT_WRITE_SYSTEM_KEY_SET.has(key),
  );
  const extraShape = Object.fromEntries(extras.map((key) => [key, z.unknown().optional()]));
  const shapeSchema = extras.length > 0 ? baseSchema.extend(extraShape).strict() : baseSchema;
  return z.preprocess(preprocessContactWriteRecord, shapeSchema);
}

/** Contact write DTO: strict allowlist (system keys ∪ Setup custom field keys). */
export function buildContactWriteSchema(extraFieldKeys: string[] = []): z.ZodTypeAny {
  return buildStrictContactSchema(contactWriteBaseObjectSchema, extraFieldKeys);
}

/** Contact merge write DTO: strict allowlist, tolerant of already-persisted legacy phone formats. */
export function buildContactMergeWriteSchema(extraFieldKeys: string[] = []): z.ZodTypeAny {
  return buildStrictContactSchema(contactMergeBaseObjectSchema, extraFieldKeys);
}

/** System-keys-only write schema (no Setup custom keys). Prefer `buildContactWriteSchema` on tenant writes. */
export const contactWriteSchema = buildContactWriteSchema();

/** Wire-level contact write DTO (passthrough for custom setup fields). */
export const contactWireWriteSchema = z.preprocess(
  preprocessContactWriteRecord,
  contactWriteRawObjectSchema.passthrough(),
);

/** Wire-level contact merge DTO (passthrough + legacy-phone tolerant). */
export const contactWireMergeSchema = z.preprocess(
  preprocessContactWriteRecord,
  contactMergeRawObjectSchema.passthrough(),
);

export function buildContactMergeBodySchema(extraFieldKeys: string[] = []) {
  const base = z
    .object({
      keepId: z.union([z.string(), z.number()]),
      deleteId: z.union([z.string(), z.number()]),
      merged: buildContactMergeWriteSchema(extraFieldKeys).optional(),
    })
    .strict();
  return z.preprocess((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return sanitizeContactMergeBody(deepSanitizeStrings(raw) as Record<string, unknown>);
  }, base);
}

export const contactsWorkDrillDownSchema = z
  .object({
    gender: z.string().optional(),
    search: z.string().max(500).optional(),
  })
  .strict();

const contactsSavedReportCreateBaseSchema = z
  .object({
    name: z.string().min(1).max(200),
    drillDown: contactsWorkDrillDownSchema,
    shareScope: z.enum(["private", "roles", "users", "global"]).optional(),
    sharedWithRoles: z.array(z.string()).optional(),
    sharedWithUserIds: z.array(z.string()).optional(),
  })
  .strict();

export const contactsSavedReportCreateSchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  return deepSanitizeStrings(raw);
}, contactsSavedReportCreateBaseSchema);

// Operation payloads (Google-sync, VCF export, duplicate scan) live in their own
// module for the ADR-001 line bands; re-exported so the surface is unchanged.
export {
  contactGoogleSyncConfigSchema,
  contactGoogleSyncAuditSchema,
  contactGoogleSyncExchangeSchema,
  contactsVcfExportBodySchema,
  contactsDuplicateScanBodySchema,
} from "./contactsOperations.dto.js";

const partialDuplicatePhoneSchema = z
  .object({
    label: z.string().optional(),
    number: z.string().optional(),
    countryCode: z.string().optional(),
    isPrimary: z.boolean().optional(),
    whatsappStatus: whatsappStatusOptionalSchema,
  })
  .passthrough();

export function buildContactDuplicateCheckBodySchema(_extraFieldKeys: string[] = []) {
  const partialContactSchema = contactWriteRawObjectSchema
    .partial()
    .extend({
      firstName: z.string().optional(),
      dob: z.string().optional(),
      phones: z.array(partialDuplicatePhoneSchema).optional(),
    })
    .passthrough();
  const base = z
    .object({
      contact: partialContactSchema,
    })
    .strict();
  return z.preprocess((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    return sanitizeContactMergeBody(deepSanitizeStrings(raw) as Record<string, unknown>);
  }, base);
}
