import { useMemo } from "react";
import {
  buildContactWriteSchema,
  buildDynamicContactSchema,
  collectContactWriteExtraFieldKeys,
  formatZodIssues,
  overlayLookupOptionsOnFields,
  withSavedContactOptions,
  type Contact,
  type FieldConfig,
  type ValidationError,
} from "@mms/contracts";
import { useContactConfig } from "../components/ContactConfigContext.js";
import { useGlobalSettings } from "@mms/fe-core/lib/useGlobalSettings";
import { usePermissions } from "../hooks/usePermissions.js";

/** The control an issue belongs to. `name` is composed from first name, so it shares its control. */
function controlKey(issue: ValidationError): string {
  const fieldId = issue.fieldId === "name" ? "firstName" : issue.fieldId;
  return `${issue.tabId}|${fieldId}|${issue.index ?? ""}`;
}

/**
 * Contact form validation.
 *
 * Two rule sets, merged: the static wire DTO (shape/type guards shared with the
 * server's Fastify schema) and the tenant's field blueprint (enabled/required
 * tabs and per-field required/type rules). The server enforces the blueprint on
 * every write, so validating it here too keeps required-field errors inline and
 * avoids a guaranteed 400 round-trip. List values the `saved` contact already holds stay valid.
 */
export function useContactValidation(
  saved?: Contact,
): (contactDraft: unknown) => ValidationError[] {
  const settings = useGlobalSettings();
  const {
    fields: rawFields,
    enabledTabIds,
    requiredTabIds,
    formTabs,
    fieldConfigVersion,
    genders,
    socialPlatforms,
    relationships,
    phoneLabels,
    emailLabels,
    addressLabels,
    educationDegrees,
    employmentTypes,
    skillCategories,
    skillProficiencies,
    tags,
    bankNames,
  } = useContactConfig();
  const { role } = usePermissions();
  const viewerRole = role ?? undefined;
  const language = settings.language;

  return useMemo(() => {
    const listedFields = overlayLookupOptionsOnFields(rawFields, {
      genders,
      socialPlatforms,
      relationships,
      phoneLabels,
      emailLabels,
      addressLabels,
      educationDegrees,
      employmentTypes,
      skillCategories,
      skillProficiencies,
      tags,
      bankNames,
    });
    const fields = withSavedContactOptions(listedFields, [saved]);
    const enabledTabs = [...enabledTabIds];
    const requiredTabs = [...requiredTabIds];
    const fieldConfig: FieldConfig = {
      version: fieldConfigVersion,
      enabledTabs,
      requiredTabs,
      fields,
      ...(formTabs ? { formTabs } : {}),
    };
    const writeSchema = buildContactWriteSchema(collectContactWriteExtraFieldKeys(fieldConfig));
    const dynamicSchema = buildDynamicContactSchema(
      fieldConfig,
      new Set(enabledTabs),
      new Set(requiredTabs),
      fields,
      language,
      viewerRole,
    );

    return (contactDraft: unknown): ValidationError[] => {
      const parsedDynamic = dynamicSchema.safeParse(contactDraft);
      const blueprintErrors = parsedDynamic.success
        ? []
        : formatZodIssues(parsedDynamic.error, contactDraft, fields, language);

      const parsedBase = writeSchema.safeParse(contactDraft);
      if (parsedBase.success) return blueprintErrors;

      // The blueprint words its errors for people ("First Name is required"); the wire DTO
      // only has Zod's defaults, so it speaks up only for controls the blueprint passed.
      const covered = new Set(blueprintErrors.map(controlKey));
      const wireErrors = formatZodIssues(parsedBase.error, contactDraft, fields, language).filter(
        (issue) => !covered.has(controlKey(issue)),
      );
      return [...blueprintErrors, ...wireErrors];
    };
  }, [
    saved,
    rawFields,
    genders,
    socialPlatforms,
    relationships,
    phoneLabels,
    emailLabels,
    addressLabels,
    educationDegrees,
    employmentTypes,
    skillCategories,
    skillProficiencies,
    tags,
    bankNames,
    enabledTabIds,
    requiredTabIds,
    formTabs,
    fieldConfigVersion,
    language,
    viewerRole,
  ]);
}
