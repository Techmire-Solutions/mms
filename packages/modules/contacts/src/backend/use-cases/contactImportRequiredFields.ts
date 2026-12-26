import type { Contact } from "@mms/contracts";
import {
  ContactBlueprintValidationError,
  validateContactDynamic,
} from "./contactBlueprintValidation.js";
import { mergeContactPatch, stripClientSoftDeleteFields } from "./contactValidationUseCases.js";
import { stripUnreadableContactWriteKeys } from "./contactViewerWriteGuard.js";
import type { ContactWriteContext } from "./contactWriteContextTypes.js";

/**
 * Predicts, per import row, whether its save would be refused by the workspace's field rules
 * (a missing required field, or a value the field does not accept). A row that matches a saved
 * contact is checked as it would be saved: merged onto that contact, so a value already on record
 * counts. Returns one reason (or null) per row, worded like the import's own failure.
 */
export async function findContactImportFieldIssues(
  tenant: string,
  rows: readonly Contact[],
  savedMatches: readonly (Contact | undefined)[],
  context: ContactWriteContext,
  options: { viewerRole?: string; language?: string },
): Promise<Array<string | null>> {
  const { fieldConfig } = context;
  const { viewerRole, language } = options;
  if (!fieldConfig) return rows.map(() => null);
  const reasons: Array<string | null> = [];
  for (const [index, row] of rows.entries()) {
    const patch = stripUnreadableContactWriteKeys(
      stripClientSoftDeleteFields(row),
      viewerRole,
      fieldConfig,
    );
    const saved = savedMatches[index];
    try {
      await validateContactDynamic(tenant, saved ? mergeContactPatch(saved, patch) : patch, {
        viewerRole,
        language,
        fieldConfig,
        savedContacts: [saved],
      });
      reasons.push(null);
    } catch (error: unknown) {
      if (!(error instanceof ContactBlueprintValidationError)) throw error;
      const name = row.name?.trim() || [row.firstName, row.lastName].filter(Boolean).join(" ");
      reasons.push((name ? `${name}: ${error.message}` : error.message).slice(0, 500));
    }
  }
  return reasons;
}
