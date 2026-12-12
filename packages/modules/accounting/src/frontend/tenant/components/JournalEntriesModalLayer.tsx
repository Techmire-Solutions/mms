import React from "react";
import { createCopyDraft } from "@mms/fe-core/forms";
import { AnimatePresence } from "framer-motion";
import { ModuleTrashConfirmDialogs } from "@mms/fe-core/components/ModuleTrashConfirmDialogs";
import { isManuallyReversibleJournalSource, type JournalReversalRequest } from "@mms/contracts";
import type { Account, FiscalYear, JournalEntry } from "../index";
import { JournalEntryDetail } from "../index";
import { JournalEntryForm } from "./JournalEntryForm";
import { JournalReverseDialog } from "./JournalReverseDialog";
import type { JournalEntrySave } from "../lib/journalEntriesTypes";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { isVoucherPrintable } from "../index";
import { usePaymentVoucherPrint } from "../hooks/usePaymentVoucherPrint";
import { useJournalEntryDetail } from "../hooks/useAccountingQueries";
// `usePostingPeriods` lives in the ledger-ops hook module (close/reopen mutations + periods).
import { usePostingPeriods } from "../hooks/useAccountingLedgerOps";

export type JournalModalMode = "new" | "edit" | "copy" | "view" | null;

export interface JournalEntriesModalLayerProps {
  modal: JournalModalMode;
  canWrite: boolean;
  canDelete: boolean;
  selected: JournalEntry | null;
  accounts: Account[];
  entries: JournalEntry[];
  fiscalYears: FiscalYear[];
  decimalSeparator?: "period" | "comma";
  requireNarration?: boolean;
  onSave: JournalEntrySave;
  onAccountsChange?: (
    updater: Account[] | ((prev: Account[]) => Account[]),
  ) => Promise<void> | void;
  onCloseModal: () => void;
  onEditSelected: () => void;
  onRequestReverse: (entry: JournalEntry) => void;
  onRestoreEntry?: (id: string) => void | Promise<void>;
  pendingTrashId: string | null;
  onPendingTrashIdChange: (id: string | null) => void;
  confirmBulkOpen: boolean;
  onConfirmBulkOpenChange: (open: boolean) => void;
  showDeleted: boolean;
  selectedIds: string[];
  onConfirmRowTrash: () => void;
  onConfirmBulkTrash: () => void;
  pendingReverseEntry: JournalEntry | null;
  onPendingReverseEntryChange: (entry: JournalEntry | null) => void;
  onConfirmReverse: (request: JournalReversalRequest) => Promise<boolean>;
  t: TranslationFunction;
}

export function JournalEntriesModalLayer({
  modal,
  canWrite,
  canDelete,
  selected,
  accounts,
  entries,
  fiscalYears,
  decimalSeparator,
  requireNarration,
  onSave,
  onAccountsChange,
  onCloseModal,
  onEditSelected,
  onRequestReverse,
  onRestoreEntry,
  pendingTrashId,
  onPendingTrashIdChange,
  confirmBulkOpen,
  onConfirmBulkOpenChange,
  showDeleted,
  selectedIds,
  onConfirmRowTrash,
  onConfirmBulkTrash,
  pendingReverseEntry,
  onPendingReverseEntryChange,
  onConfirmReverse,
  t,
}: JournalEntriesModalLayerProps): React.JSX.Element {
  const printVoucher = usePaymentVoucherPrint(accounts);
  // The register list ships headers only (`includeLines=false`); the drawer and the
  // edit form read the full entry (lines/tags/attachments) by id when they open —
  // editing the header row opened a blank voucher with Save disabled.
  const detailResult = useJournalEntryDetail(
    modal === "view" || modal === "edit" || modal === "copy" ? (selected?.id ?? null) : null,
  );
  // Unconditional hook: `undefined` disables the query until a reverse is requested.
  const pendingReversePeriods = usePostingPeriods(pendingReverseEntry?.fiscal_year_id);
  const selectedWithLines =
    detailResult.data && detailResult.data.id === selected?.id ? detailResult.data : selected;
  const copyInitial: JournalEntry | null =
    modal === "copy" && selectedWithLines
      ? (createCopyDraft(selectedWithLines, {
          omitKeys: [
            "ref",
            "posted_at",
            "posted_by",
            "reversed_entry_id",
            "reversed_ref",
            "active_reversal_entry_id",
            "reversal_reason",
            "source_type",
            "source_id",
            "created_by",
          ],
          overrides: {
            id: "",
            ref: "",
            status: "draft",
            attachments: [],
          },
        }) as JournalEntry)
      : null;
  const formReady =
    modal === "new" ||
    modal === "edit" ||
    (modal === "copy" && (!detailResult.isLoading || selectedWithLines?.id === selected?.id));
  return (
    <>
      <AnimatePresence>
        {canWrite && formReady && (modal === "new" || modal === "edit" || modal === "copy") && (
          <JournalEntryForm
            accounts={accounts}
            entries={entries}
            initial={modal === "edit" ? selectedWithLines : copyInitial}
            fiscalYears={fiscalYears}
            decimalSeparator={decimalSeparator}
            requireNarration={requireNarration}
            onSave={onSave}
            onAccountsChange={onAccountsChange}
            onClose={onCloseModal}
          />
        )}
        {modal === "view" &&
          selected &&
          (() => {
            const entry = selectedWithLines ?? selected;
            const reversedBy = entry.ref
              ? entries.find(
                  (candidate) =>
                    candidate.id !== entry.id &&
                    !candidate.deletedAt &&
                    candidate.reversed_ref === entry.ref,
                )
              : undefined;
            const canReverse =
              canWrite &&
              !entry.deletedAt &&
              !reversedBy &&
              isManuallyReversibleJournalSource(entry.source_type);
            return (
              <JournalEntryDetail
                entry={entry}
                accounts={accounts}
                reversedByRef={reversedBy?.ref}
                onClose={onCloseModal}
                onEdit={canWrite && !entry.deletedAt ? onEditSelected : undefined}
                onReverse={canReverse ? () => onRequestReverse(entry) : undefined}
                onRestore={
                  canDelete && entry.deletedAt && onRestoreEntry
                    ? () => onRestoreEntry?.(entry.id)
                    : undefined
                }
                canRestore={canDelete}
                onPrintVoucher={
                  isVoucherPrintable(entry, accounts) ? () => void printVoucher(entry) : undefined
                }
              />
            );
          })()}
      </AnimatePresence>

      <ModuleTrashConfirmDialogs
        pendingTrashId={pendingTrashId}
        onPendingTrashIdChange={onPendingTrashIdChange}
        confirmBulkOpen={confirmBulkOpen}
        onConfirmBulkOpenChange={onConfirmBulkOpenChange}
        showDeleted={showDeleted}
        selectedCount={selectedIds.length}
        i18nNamespace="accounting"
        onConfirmRowTrash={onConfirmRowTrash}
        onConfirmBulkTrash={onConfirmBulkTrash}
        labels={{
          singleDescription: t("accounting.trash.deleteEntryConfirm"),
        }}
      />

      {pendingReverseEntry && (
        <JournalReverseDialog
          key={pendingReverseEntry.id}
          entry={pendingReverseEntry}
          fiscalYears={fiscalYears}
          postingPeriods={pendingReversePeriods.data ?? []}
          onOpenChange={(open) => {
            if (!open) onPendingReverseEntryChange(null);
          }}
          onConfirm={onConfirmReverse}
        />
      )}
    </>
  );
}
