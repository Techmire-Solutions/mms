import React, { useCallback, useState } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { BackgroundJobRecord, Contact } from "@mms/contracts";
import { CONTACTS_IMPORT_MAX_BATCH, contactsTransferSchema } from "@mms/contracts";
import { StandardModuleCsvImportDialog } from "@mms/fe-core/components/StandardModuleCsvImportDialog";
import {
  getImportRowBlankKeys,
  type ModuleCsvImportAttemptContext,
  type ModuleCsvImportProgress,
  type ModuleCsvImportSubmitRows,
} from "@mms/fe-core/backgroundJobs";
import { chunkContactsForImport } from "@mms/mod-contacts/frontend/tenant/lib/contactsImportBatching";
import { startServerContactsImport } from "@mms/mod-contacts/frontend/tenant/lib/startServerContactsImport";
import { useInvalidateContactsQueries } from "../hooks/useContactMutations";
import { toContactImportRow } from "../lib/contactsCsvImportRow";

/** Row key the server reads for columns the file left blank (see contactImportClearedFields). */
const CLEARED_FIELDS_KEY = "_clearedFields";

/** The import row plus the columns this file row left blank, when there are any. */
function toContactImportRowWithBlanks(row: Contact): Contact {
  const next = toContactImportRow(row);
  const blank = getImportRowBlankKeys(row);
  return blank.length > 0 ? { ...next, [CLEARED_FIELDS_KEY]: [...blank] } : next;
}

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
  context: ModuleCsvImportAttemptContext,
  clearBlankCells: boolean,
): Promise<BackgroundJobRecord> {
  const total = rows.length;
  // Blank cells erase saved values only when the user turned that on in the review.
  const toRow = clearBlankCells ? toContactImportRowWithBlanks : toContactImportRow;
  const batches = chunkContactsForImport(rows.map(toRow), CONTACTS_IMPORT_MAX_BATCH);
  let imported = 0;
  let failed = 0;
  // Added/updated split across batches; null once any batch did not report it.
  let added: number | null = 0;
  let updated: number | null = 0;
  let lastJob: BackgroundJobRecord | null = null;
  let lastError: unknown;
  // Source-file row numbers across every batch; the hook supplies them from the manifest mapper.
  const errors: Array<{ row: number; reason: string; kind?: "duplicate" }> = [];
  let batchStart = 0;

  for (const [batchIndex, batch] of batches.entries()) {
    const batchRowNumbers = context.sourceRowNumbers.slice(batchStart, batchStart + batch.length);
    const batchSourceRowOffset =
      (batchRowNumbers[0] ?? context.sourceRowOffset + batchStart + 1) - 1;
    try {
      const job = await startServerContactsImport({
        contacts: batch,
        label: t("contacts.import.importing", { count: total }),
        idempotencyKey: `${context.idempotencyKey}-b${batchIndex}`,
        sourceRowOffset: batchSourceRowOffset,
        // Exact sheet rows: rows skipped by the file check leave gaps the offset cannot express.
        ...(batchRowNumbers.length === batch.length ? { rowNumbers: batchRowNumbers } : {}),
        ...(context.existingPolicy ? { existingPolicy: context.existingPolicy } : {}),
        // Overall counts across batches: the job reports its own batch progress.
        onProgress: (jobState) => {
          onProgress({ current: imported + (jobState.progress?.current ?? 0), total });
        },
      });
      lastJob = job;
      const batchImported = job.progress?.current ?? batch.length;
      imported += batchImported;
      // Rows skipped as duplicates of saved contacts are not failures.
      const batchSkipped = (job.errors ?? []).filter((issue) => issue.kind === "duplicate").length;
      failed += Math.max(batch.length - batchImported - batchSkipped, 0);
      added = added !== null && typeof job.addedCount === "number" ? added + job.addedCount : null;
      updated =
        updated !== null && typeof job.updatedCount === "number"
          ? updated + job.updatedCount
          : null;
      for (const issue of job.errors ?? []) {
        errors.push({
          row: issue.row,
          reason: issue.reason,
          ...(issue.kind ? { kind: issue.kind } : {}),
        });
      }
    } catch (error) {
      lastError = error;
      failed += batch.length;
      const reason = error instanceof Error ? error.message : t("contacts.import.failed");
      batch.forEach((_, index) =>
        errors.push({
          row: batchRowNumbers[index] ?? context.sourceRowOffset + batchStart + index + 1,
          reason,
        }),
      );
    }
    batchStart += batch.length;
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
    // Partial counts would mislead: show the split only when every batch reported it.
    addedCount: added ?? undefined,
    updatedCount: updated ?? undefined,
    ...(errors.length > 0 ? { errors: errors.slice(0, 500) } : {}),
  };
}

/** Preflight batches carry the import records plus blank columns, so emptied fields show. */
const contactsPreflightBody = (batch: {
  rows: Contact[];
  rowNumbers: number[];
  sourceRowOffset: number;
}) => ({
  contacts: batch.rows.map(toContactImportRowWithBlanks),
  rowNumbers: batch.rowNumbers,
  sourceRowOffset: batch.sourceRowOffset,
});

/** Standardized CSV import dialog for Contacts using SSOT schema. */
export function ContactsCsvImportDialog({
  open,
  onClose,
  canWrite,
}: ContactsCsvImportDialogProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const invalidateContacts = useInvalidateContactsQueries();
  const [clearBlankCells, setClearBlankCells] = useState(false);
  const submitRows = useCallback<ModuleCsvImportSubmitRows<Contact>>(
    (rows, onProgress, context) => submitContactRows(rows, onProgress, t, context, clearBlankCells),
    [t, clearBlankCells],
  );
  const handleClose = useCallback(() => {
    setClearBlankCells(false);
    onClose();
  }, [onClose]);

  return (
    <StandardModuleCsvImportDialog<Contact>
      open={open}
      onClose={handleClose}
      canWrite={canWrite}
      apiPath="/api/contacts/import"
      preflightPath="/api/contacts/import/preflight"
      preflightBody={contactsPreflightBody}
      defaultExistingPolicy="skip"
      schema={contactsTransferSchema}
      submitRows={submitRows}
      onSuccess={invalidateContacts}
      navKey="nav.contacts"
      clearBlankCells={{ checked: clearBlankCells, onChange: setClearBlankCells }}
    />
  );
}
