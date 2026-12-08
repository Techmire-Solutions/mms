import React, { useCallback } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { BackgroundJobRecord, Contact } from "@mms/contracts";
import { CONTACTS_IMPORT_MAX_BATCH, contactsTransferSchema } from "@mms/contracts";
import { StandardModuleCsvImportDialog } from "@mms/fe-core/components/StandardModuleCsvImportDialog";
import type {
  ModuleCsvImportProgress,
  ModuleCsvImportSubmitRows,
} from "@mms/fe-core/backgroundJobs";
import { chunkContactsForImport } from "@mms/mod-contacts/frontend/tenant/lib/contactsImportBatching";
import { startServerContactsImport } from "@mms/mod-contacts/frontend/tenant/lib/startServerContactsImport";
import { useInvalidateContactsQueries } from "../hooks/useContactMutations";
import { toContactImportRow } from "../lib/contactsCsvImportRow";

export interface ContactsCsvImportDialogProps {
  open: boolean;
  onClose: () => void;
  canWrite: boolean;
}

/**
 * Queues the transfer rows in server-sized batches. A failed batch does not abort the rest:
 * failures are counted and the returned terminal job reports the aggregate outcome so the
 * dialog can reach its "Import complete" state.
 */
async function submitContactRows(
  rows: Contact[],
  onProgress: (progress: ModuleCsvImportProgress) => void,
  t: TranslationFunction,
): Promise<BackgroundJobRecord> {
  const total = rows.length;
  const batches = chunkContactsForImport(rows.map(toContactImportRow), CONTACTS_IMPORT_MAX_BATCH);
  let imported = 0;
  let failed = 0;
  let lastJob: BackgroundJobRecord | null = null;
  let lastError: unknown;
  // File-relative row numbers (1 = first data row) across every batch.
  const errors: Array<{ row: number; reason: string }> = [];
  let offset = 0;

  for (const batch of batches) {
    try {
      const job = await startServerContactsImport({
        contacts: batch,
        label: t("contacts.import.importing", { count: total }),
        // Overall counts across batches: the job reports its own batch progress.
        onProgress: (jobState) => {
          onProgress({ current: imported + (jobState.progress?.current ?? 0), total });
        },
      });
      lastJob = job;
      const batchImported = job.progress?.current ?? batch.length;
      imported += batchImported;
      failed += Math.max(batch.length - batchImported, 0);
      for (const issue of job.errors ?? []) {
        errors.push({ row: offset + issue.row, reason: issue.reason });
      }
    } catch (error) {
      lastError = error;
      failed += batch.length;
      const reason = error instanceof Error ? error.message : t("contacts.import.failed");
      batch.forEach((_, index) => errors.push({ row: offset + index + 1, reason }));
    }
    offset += batch.length;
    onProgress({ current: imported, total });
  }

  if (!lastJob) {
    throw lastError instanceof Error ? lastError : new Error(t("contacts.import.failed"));
  }

  return {
    ...lastJob,
    label:
      failed > 0
        ? t("contacts.import.importedWithFailures", { imported, total, failed })
        : t("contacts.import.imported", { imported, total }),
    progress: { current: imported, total },
    ...(errors.length > 0 ? { errors: errors.slice(0, 500) } : {}),
  };
}

/** Standardized CSV import dialog for Contacts using SSOT schema. */
export function ContactsCsvImportDialog({
  open,
  onClose,
  canWrite,
}: ContactsCsvImportDialogProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const invalidateContacts = useInvalidateContactsQueries();
  const submitRows = useCallback<ModuleCsvImportSubmitRows<Contact>>(
    (rows, onProgress) => submitContactRows(rows, onProgress, t),
    [t],
  );

  return (
    <StandardModuleCsvImportDialog<Contact>
      open={open}
      onClose={onClose}
      canWrite={canWrite}
      apiPath="/api/contacts/import"
      schema={contactsTransferSchema}
      submitRows={submitRows}
      onSuccess={invalidateContacts}
      navKey="nav.contacts"
    />
  );
}
