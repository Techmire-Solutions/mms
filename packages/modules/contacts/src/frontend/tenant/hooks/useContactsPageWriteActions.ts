import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CONTACTS_MODULE_MANIFEST,
  mergeContactEditSavePayload,
  type Contact,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { createCopyDraft } from "@mms/fe-core/forms";
import { notify } from "@mms/fe-core/notify";
import { apiJson } from "@mms/fe-core/api/client";
import { startContactsDuplicateScan } from "@mms/mod-contacts/frontend/tenant/lib/startServerContactsBackgroundJobs";
import {
  CONTACTS_DUPLICATES_QUERY_KEY,
  CONTACTS_METRICS_QUERY_KEY,
  contactDetailQueryKey,
  fetchContactById,
} from "./useContacts.js";
import type { useContactsCrudActions } from "./useContactsCrudActions.js";

type CrudActions = ReturnType<typeof useContactsCrudActions>;

export function useContactsPageWriteActions({
  canWrite,
  shownCount,
  selected,
  setSelected,
  editContact,
  setEditContact,
  setCopyDraft,
  setShowForm,
  setShowDuplicates,
  openingDuplicates,
  setOpeningDuplicates,
  crud,
}: {
  canWrite: boolean;
  shownCount: number;
  selected?: Array<string | number>;
  setSelected?: (ids: Array<string | number>) => void;
  editContact: Contact | null;
  setEditContact: (contact: Contact | null) => void;
  setCopyDraft?: (draft: Partial<Contact> | null) => void;
  setShowForm: (open: boolean) => void;
  setShowDuplicates: (open: boolean) => void;
  openingDuplicates: boolean;
  setOpeningDuplicates: (open: boolean) => void;
  crud: Pick<
    CrudActions,
    | "updateContact"
    | "handleError"
    | "saveContact"
    | "mergeContacts"
    | "importContacts"
    | "bulkTagContacts"
  >;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const {
    updateContact,
    handleError,
    saveContact,
    mergeContacts,
    importContacts,
    bulkTagContacts,
  } = crud;

  const activeEditId = editContact?.id != null ? String(editContact.id) : undefined;

  const handleOpenDuplicates = useCallback(async () => {
    if (openingDuplicates) return;
    const needsAsyncScan = shownCount >= CONTACTS_MODULE_MANIFEST.duplicateScanAsyncMinContacts;
    if (needsAsyncScan) {
      setOpeningDuplicates(true);
      try {
        const job = await startContactsDuplicateScan(t("contacts.jobs.duplicateScanLabel"));
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: CONTACTS_DUPLICATES_QUERY_KEY }),
          // The Potential Duplicates card reads the same pair list: refresh it with the scan.
          queryClient.invalidateQueries({ queryKey: CONTACTS_METRICS_QUERY_KEY }),
        ]);
        // Report the count the dialog and card will show (dismissed pairs excluded), not the
        // scan job's own tally, so the toast can never disagree with them.
        const pairCount = await apiJson<{ total?: number }>(
          "/api/contacts/duplicates?page=1&limit=1",
        )
          .then((page) => page.total ?? job.progress?.current ?? 0)
          .catch(() => job.progress?.current ?? 0);
        notify.success(t("contacts.duplicates.scanComplete", { count: pairCount }));
      } catch {
        notify.error(t("contacts.duplicates.scanFailed"));
        return;
      } finally {
        setOpeningDuplicates(false);
      }
    }
    setShowDuplicates(true);
  }, [openingDuplicates, shownCount, t, queryClient, setOpeningDuplicates, setShowDuplicates]);

  const openForm = useCallback(
    (contact: Contact | null = null) => {
      if (!canWrite) return;
      setCopyDraft?.(null);
      setEditContact(contact);
      setShowForm(true);
    },
    [canWrite, setCopyDraft, setEditContact, setShowForm],
  );

  const handleEdit = openForm;
  const handleCreateContact = useCallback(() => openForm(null), [openForm]);
  const handleCopy = useCallback(
    async (contact: Contact) => {
      if (!canWrite) return;
      const contactId = String(contact.id);
      const fullContact =
        (await queryClient
          .fetchQuery({
            queryKey: contactDetailQueryKey(contactId),
            queryFn: ({ signal }) => fetchContactById(contactId, signal),
          })
          .catch(() => contact)) ?? contact;
      const draft = createCopyDraft(fullContact, {
        omitKeys: [
          "cnic",
          "phones",
          "emails",
          "avatar",
          "avatarUrl",
          "familyLinks",
          "relationships",
          "activities",
          "attachments",
        ],
      });
      setEditContact(null);
      setCopyDraft?.(draft);
      setShowForm(true);
    },
    [canWrite, queryClient, setCopyDraft, setEditContact, setShowForm],
  );

  const handleSave = useCallback(
    async (contactDraft: Contact): Promise<void> => {
      if (!canWrite) {
        throw new Error(t("contacts.form.writeDenied"));
      }
      const isCreatingContact = !editContact;
      const cachedDetail = activeEditId
        ? queryClient.getQueryData<Contact>(contactDetailQueryKey(activeEditId))
        : undefined;
      const authoritativeExisting =
        cachedDetail && editContact && String(cachedDetail.id) === String(editContact.id)
          ? cachedDetail
          : editContact;
      const payload = mergeContactEditSavePayload(authoritativeExisting, contactDraft);

      const saved = await saveContact(payload, isCreatingContact);
      if (isCreatingContact && saved) {
        setEditContact(saved);
      }
    },
    [canWrite, t, editContact, activeEditId, queryClient, saveContact, setEditContact],
  );

  const handleUpdateContact = useCallback(
    (updated: Contact): Promise<void> => {
      if (!canWrite) {
        return Promise.reject(new Error(t("contacts.form.writeDenied")));
      }
      return updateContact
        .mutateAsync({ id: String(updated.id), contact: updated })
        .then(() => undefined)
        .catch((err: unknown) => {
          handleError(err, "contacts.update_contact");
          throw err;
        });
    },
    [canWrite, t, updateContact, handleError],
  );

  const handleImport = useCallback(
    async (
      list: Contact[],
      options?: { onProgress?: (progress: { imported: number; total: number }) => void },
    ): Promise<{ succeeded: number; failed: number }> => {
      if (!canWrite) {
        throw new Error(t("contacts.form.writeDenied"));
      }
      return importContacts(list, options);
    },
    [canWrite, t, importContacts],
  );

  const handleMerge = useCallback(
    async (
      keepId: string | number,
      deleteId: string | number,
      mergedData: Contact,
      keepUpdatedAt?: string,
      options?: { silent?: boolean; skipInvalidation?: boolean },
    ): Promise<Contact> => {
      if (!canWrite) {
        throw new Error(t("contacts.form.writeDenied"));
      }
      return mergeContacts(keepId, deleteId, mergedData, keepUpdatedAt, options);
    },
    [canWrite, t, mergeContacts],
  );

  const handleBulkTag = useCallback(
    async (tags: string[], mode: "add" | "remove" = "add") => {
      if (!canWrite) {
        throw new Error(t("contacts.form.writeDenied"));
      }
      const ids = (selected ?? []).map(String);
      if (ids.length === 0 || tags.length === 0) return;
      await bulkTagContacts(
        ids,
        mode === "add" ? tags : undefined,
        mode === "remove" ? tags : undefined,
      );
      setSelected?.([]);
    },
    [canWrite, t, selected, bulkTagContacts, setSelected],
  );

  return {
    handleOpenDuplicates,
    handleEdit,
    handleCopy,
    handleCreateContact,
    handleSave,
    handleUpdateContact,
    handleImport,
    handleMerge,
    handleBulkTag,
  };
}
