import type { Contact } from "@mms/contracts";
import { diffContactImportFields } from "./contactImportChanges.js";
import {
  mergeContactPatch,
  prepareContactRecord,
  stripClientSoftDeleteFields,
} from "./contactValidationUseCases.js";
import { stripUnreadableContactWriteKeys } from "./contactViewerWriteGuard.js";
import type { ContactWriteContext } from "./contactWriteContextTypes.js";

/**
 * Which fields an "update the saved record" import would change on `saved`, computed through the
 * same preparation the write uses (viewer field guard, merge onto the saved record, normalization),
 * so formatting differences between the file and the database never count as a change.
 * Returns `undefined` when the row cannot be prepared; the import itself reports why.
 */
export async function previewContactImportChanges(
  saved: Contact,
  incoming: Contact,
  context: ContactWriteContext,
  viewerRole: string | undefined,
): Promise<string[] | undefined> {
  try {
    const patch = stripUnreadableContactWriteKeys(
      stripClientSoftDeleteFields(incoming),
      viewerRole,
      context.fieldConfig,
    );
    const next = await prepareContactRecord(mergeContactPatch(saved, patch), saved.id, context, {
      allowLegacyPhones: true,
    });
    return diffContactImportFields(saved, next);
  } catch {
    return undefined;
  }
}
