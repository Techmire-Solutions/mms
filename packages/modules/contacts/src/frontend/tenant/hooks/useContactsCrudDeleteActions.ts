import type { AppTranslationKey } from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { apiErrorMessage } from "@mms/fe-core/api/errorMessage";
import { reportClientError } from "@mms/fe-core/reporting/clientErrorReporting";
import { useContactMutations } from "./useContacts.js";

type NotifyBulkResult = (
  succeeded: number,
  failed: number,
  singleSuccessKey: AppTranslationKey,
  multiSuccessKey: AppTranslationKey,
  conflictDetail?: string,
) => void;

/**
 * Per-row outcome of a bulk archive. `undefined` means the request itself failed
 * (transport/5xx), so no contact can be assumed archived.
 */
export type BulkDeleteOutcome = {
  succeeded: number;
  failed: number;
  blocked?: Array<{ id: string; message: string }>;
};

export function useContactsCrudDeleteActions({
  t,
  notifyBulkResult,
  notifyArchivedWithUndo,
}: {
  t: TranslationFunction;
  notifyBulkResult: NotifyBulkResult;
  notifyArchivedWithUndo?: (
    onUndo: () => void | Promise<void>,
    recordName?: string,
    options?: { description?: string },
  ) => unknown;
}) {
  const {
    deleteContact,
    bulkDeleteContacts: bulkDeleteMutation,
    bulkRestoreContacts: bulkRestoreMutation,
    restoreContact: restoreMutation,
  } = useContactMutations();

  const notifyDeleteFailed = (err: unknown, scope: string): void => {
    const reason = apiErrorMessage(err);
    notify.error(t("contacts.deleteFailed"), reason ? { description: reason } : undefined);
    reportClientError(err, { scope });
  };

  const removeContact = async (
    id: string | number,
    name?: string,
    deletionReason?: string,
  ): Promise<void> => {
    try {
      await deleteContact.mutateAsync({
        id: String(id),
        ...(deletionReason ? { deletionReason } : {}),
      });
      if (notifyArchivedWithUndo) {
        notifyArchivedWithUndo(() => restoreContactAction(String(id)), name);
      } else {
        notify.info(t("contacts.deletedTitle"), {
          description: name
            ? t("contacts.deletedDescription", { name })
            : t("contacts.deletedDescriptionDefault"),
        });
      }
    } catch (err) {
      // A 409 (contact still backs a student/staff/workshop) is a delete failure with a
      // server reason — not "could not save changes, check your connection".
      notifyDeleteFailed(err, "contacts.remove_contact");
    }
  };

  const bulkDeleteContactsAction = async (
    ids: (string | number)[],
    deletionReason?: string,
  ): Promise<BulkDeleteOutcome | undefined> => {
    if (ids.length === 0) return { succeeded: 0, failed: 0 };
    try {
      const result = await bulkDeleteMutation.mutateAsync({
        ids: ids.map(String),
        ...(deletionReason ? { deletionReason } : {}),
      });
      notifyBulkResult(
        result.succeeded,
        result.failed,
        "contacts.deletedTitle",
        "contacts.bulkDeleteSuccess",
        result.blocked?.[0]?.message,
      );
      return result;
    } catch (err) {
      notifyDeleteFailed(err, "contacts.bulk_delete");
      return undefined;
    }
  };

  const restoreContactAction = async (id: string): Promise<void> => {
    await restoreMutation.mutateAsync(id);
  };

  const bulkRestoreContactsAction = async (
    ids: (string | number)[],
  ): Promise<{
    succeeded: number;
    failed: number;
    conflicts?: Array<{ id: string; errors: Array<{ message: string }> }>;
  }> => {
    return bulkRestoreMutation.mutateAsync(ids.map(String));
  };

  return {
    removeContact,
    bulkDeleteContactsAction,
    restoreContactAction,
    bulkRestoreContactsAction,
  };
}
