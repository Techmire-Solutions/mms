import { useState } from "react";
import type { Contact } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { reportClientError } from "@mms/fe-core/reporting/clientErrorReporting";
import { useContactMutations } from "./useContactMutations";
import { extractMergeErrorMessage } from "../lib/duplicateBatchMerge";

export interface DuplicateDeleteTarget {
  pairId: string;
  contact: Contact;
}

/**
 * Archives (soft-deletes) one side of a duplicate pair instead of merging it.
 *
 * Uses the same server delete path as the directory (restorable from the archive; a
 * contact still linked to a student/staff record is refused server-side). On success the
 * pair is resolved through `onResolved` so it leaves the list immediately.
 */
export function useDuplicatePairDelete(
  onResolved: (pairId: string, deletedContactId: string) => void | Promise<void>,
) {
  const { t } = useTranslation();
  const { deleteContact } = useContactMutations();
  const [target, setTarget] = useState<DuplicateDeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async (deletionReason?: string): Promise<void> => {
    if (!target || deleting) return;
    const { pairId, contact } = target;
    setDeleting(true);
    try {
      await deleteContact.mutateAsync({
        id: String(contact.id),
        ...(deletionReason ? { deletionReason } : {}),
      });
      setTarget(null);
      notify.info(t("contacts.deletedTitle"), contact.name ? { description: contact.name } : {});
      await onResolved(pairId, String(contact.id));
    } catch (error) {
      notify.error(t("contacts.deleteFailed"), {
        description: extractMergeErrorMessage(error),
      });
      reportClientError(error, { scope: "contacts.duplicate_delete" });
    } finally {
      setDeleting(false);
    }
  };

  return { target, setTarget, deleting, confirmDelete };
}
