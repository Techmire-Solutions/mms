import {
  applyTitleCaseToContact,
  cleanContactDraft,
  dedupeContactCollections,
  dedupeContactPhones,
  filterManualContactTags,
  normalizeToE164,
  parsePhoneNumber,
  stripClientAuditFields,
  stripContactClientSoftDeleteFields,
  stripContactRetiredClassificationFields,
  syncContactScalarFields,
  validatePhoneNumberByCountry,
  type Contact,
} from "@mms/contracts";
import { ValidationError } from "@mms/be-core/http/errors";
import { loadContactLookupKind } from "./contactLookupsService.js";
import { loadContactRuntimeDefaults } from "./contactLoadUseCases.js";
import {
  type AssertContactUniqueFieldsOptions,
  ContactUniqueFieldError,
  assertContactUniqueFields,
} from "./contactUniqueValidation.js";
import type { ContactCountryCodeRow, ContactWriteContext } from "./contactWriteContextTypes.js";
import { validateContactDynamic } from "./contactBlueprintValidation.js";
import { foldContactScalarItems } from "./contactScalarItems.js";

export {
  type AssertContactUniqueFieldsOptions,
  ContactUniqueFieldError,
  assertContactUniqueFields,
  validateContactDynamic,
};

export const stripClientSoftDeleteFields = stripContactClientSoftDeleteFields;

export class ContactPermissionError extends Error {
  readonly code = "forbidden" as const;

  constructor(message = "Permission denied") {
    super(message);
    this.name = "ContactPermissionError";
  }
}

/** Merge a client patch onto an existing contact, ignoring undefined keys. */
export function mergeContactPatch(existing: Contact, patch: Contact): Contact {
  const next: Contact = { ...existing };
  for (const [key, value] of Object.entries(patch) as [keyof Contact, Contact[keyof Contact]][]) {
    if (value !== undefined) {
      (next as Record<string, unknown>)[key as string] = value;
    }
  }
  return next;
}

async function normalizeContactPhones(
  contact: Contact,
  context?: ContactWriteContext,
  options?: { allowLegacyPhones?: boolean },
): Promise<Contact> {
  let phones = contact.phones;
  const phonesProvided = Array.isArray(contact.phones);
  const runtimeDefaults = context?.runtimeDefaults ?? (await loadContactRuntimeDefaults());
  const { defaultPhoneCountryCode, phoneLabel } = runtimeDefaults;
  const dialDefault = defaultPhoneCountryCode || "";
  const labelDefault = phoneLabel || "Mobile";

  // phones: undefined (not provided) + scalar phone present → rebuild a single row
  if (!phonesProvided && (contact.phone || "").trim()) {
    phones = [
      {
        label: labelDefault,
        number: (contact.phone || "").trim(),
        countryCode: dialDefault,
        isPrimary: true,
      },
    ];
  }

  if (!phones?.length) {
    // `undefined` means "the caller did not provide phones": keep them out of the
    // record so the persist layer leaves the stored rows untouched. An explicit
    // `[]` still clears them (R4-02/R4-04).
    return phones === undefined ? contact : { ...contact, phones: [] };
  }

  const countryCodes: ReadonlyArray<ContactCountryCodeRow> =
    context?.countryCodes ??
    ((await loadContactLookupKind("countryCodes")) as ContactCountryCodeRow[]);
  const knownCodes = countryCodes
    .map((row) =>
      row && typeof row === "object" && typeof row.code === "string" ? String(row.code) : "",
    )
    .filter(Boolean);

  const normalizedPhones = phones.map((phone) => {
    const fallbackCode = phone.countryCode || dialDefault;
    const trimmedNumber = (phone.number || "").trim();
    if (trimmedNumber && !options?.allowLegacyPhones) {
      const validation = validatePhoneNumberByCountry(trimmedNumber, fallbackCode);
      if (!validation.isValid) {
        throw new ValidationError(validation.error || `Invalid phone number for ${fallbackCode}`);
      }
    }
    const parsedRaw = parsePhoneNumber(trimmedNumber, fallbackCode, knownCodes);
    const e164 = normalizeToE164(parsedRaw.countryCode, parsedRaw.number);
    const parsed = parsePhoneNumber(e164, parsedRaw.countryCode, knownCodes);
    return {
      ...phone,
      countryCode: parsed.countryCode,
      number: parsed.number,
    };
  });

  return {
    ...contact,
    phones: dedupeContactPhones(normalizedPhones, dialDefault),
  };
}

export async function prepareContactRecord(
  contact: Contact,
  id?: string | number,
  context?: ContactWriteContext,
  options?: { allowLegacyPhones?: boolean },
): Promise<Contact> {
  const cleaned = cleanContactDraft(contact);
  // System tags are server-owned: a contact write can never add, rename, or
  // delete them. Reserved names are dropped from the manual tag input.
  const manualTags = filterManualContactTags(cleaned.tags ?? []);
  const cleanedWithManualTags: Contact = {
    ...(cleaned as Contact),
    tags: manualTags,
    systemTags: undefined,
  };
  const withPhones = dedupeContactCollections(
    await normalizeContactPhones(foldContactScalarItems(cleanedWithManualTags), context, options),
  );
  const withScalars = syncContactScalarFields(withPhones);
  const rawId =
    (typeof id === "string" && id.trim()) ||
    (typeof id === "number" && String(id)) ||
    (typeof withScalars.id === "string" && withScalars.id.trim()) ||
    (typeof withScalars.id === "number" && String(withScalars.id)) ||
    undefined;
  const resolvedId =
    rawId ??
    `temp-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`;
  const titled = applyTitleCaseToContact({ ...withScalars, id: resolvedId });
  // `_blueprintId` is concurrency metadata verified by `validateContactDynamic`,
  // not a contact column: never persist or echo it back.
  const { _blueprintId: _blueprintId, ...withoutBlueprint } = titled as Contact & {
    _blueprintId?: unknown;
  };
  // Audit attribution is server-owned; the acting user is stamped by the write
  // use cases *after* this step (`upsertContact` / `updateContactById`).
  return stripClientAuditFields(stripContactRetiredClassificationFields({ ...withoutBlueprint }));
}
