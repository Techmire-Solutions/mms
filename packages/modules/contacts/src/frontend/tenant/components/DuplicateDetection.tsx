import type React from "react";
import { AnimatePresence } from "framer-motion";
import type { Contact } from "@mms/contracts";
import { MergePreview } from "./DuplicateMergePreview.js";
import { DuplicateDetectionModal } from "./DuplicateDetectionModal.js";
import { useDuplicateDetectionState } from "../hooks/useDuplicateDetectionState";
import { useDuplicatePairDelete } from "../hooks/useDuplicatePairDelete";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { useTranslation } from "@mms/fe-core/i18n";

export interface DuplicateDetectionProps {
  onClose: () => void;
  onMerge: (
    keepId: string | number,
    deleteId: string | number,
    mergedData: Contact,
    keepUpdatedAt?: string,
    options?: { silent?: boolean; skipInvalidation?: boolean },
  ) => Promise<Contact | void>;
  canWrite?: boolean;
  /** Enables archiving one side of a pair instead of merging (`contacts.delete`). */
  canDelete?: boolean;
}

/**
 * DuplicateDetection component that finds duplicate contacts dynamically
 * and allows the user to merge them.
 */
export function DuplicateDetection({
  onClose,
  onMerge,
  canWrite = false,
  canDelete = false,
}: DuplicateDetectionProps): React.JSX.Element {
  const { t } = useTranslation();
  const {
    prefs,
    pairsLoading,
    pairsFetching,
    pairsError,
    refetchPairs,
    hasMore,
    loadingAll,
    loadedPairsCount,
    activePairs,
    totalPairs,
    tierCounts,
    searchQuery,
    setSearchQuery,
    tierFilter,
    setTierFilter,
    keepIndex,
    merging,
    confirming,
    totalMerged,
    mergedIntoCount,
    highConfidenceCount,
    batchMerging,
    batchConfirmOpen,
    setBatchConfirmOpen,
    handleBatchMergeHighConfidence,
    mergeAllMerging,
    mergeAllConfirmOpen,
    setMergeAllConfirmOpen,
    handleMergeAll,
    setMerging,
    handleLoadMoreDuplicates,
    handleLoadAllDuplicates,
    handleMergeConfirm,
    handleDismiss,
    handleContactDeleted,
    setKeepIndexForPair,
  } = useDuplicateDetectionState({ onMerge });
  const pairDelete = useDuplicatePairDelete(handleContactDeleted ?? handleDismiss);
  const deleteName = pairDelete.target?.contact.name;

  return (
    <>
      <DuplicateDetectionModal
        prefs={prefs}
        pairsLoading={pairsLoading}
        pairsFetching={pairsFetching}
        pairsError={pairsError}
        hasMore={hasMore}
        loadingAll={loadingAll}
        loadedPairsCount={loadedPairsCount}
        activePairs={activePairs}
        totalPairs={totalPairs}
        tierCounts={tierCounts}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        tierFilter={tierFilter}
        setTierFilter={setTierFilter}
        keepIndex={keepIndex}
        totalMerged={totalMerged}
        mergedIntoCount={mergedIntoCount}
        highConfidenceCount={highConfidenceCount}
        batchMerging={batchMerging}
        batchConfirmOpen={batchConfirmOpen}
        setBatchConfirmOpen={setBatchConfirmOpen}
        onBatchMergeConfirm={handleBatchMergeHighConfidence}
        mergeAllMerging={mergeAllMerging}
        mergeAllConfirmOpen={mergeAllConfirmOpen}
        setMergeAllConfirmOpen={setMergeAllConfirmOpen}
        onMergeAllConfirm={handleMergeAll}
        canWrite={canWrite}
        canDelete={canDelete}
        onDeleteContact={(pair, contactIndex) => {
          const contact = pair.contacts[contactIndex];
          if (contact) pairDelete.setTarget({ pairId: pair.id, contact });
        }}
        onClose={onClose}
        onMergePair={setMerging}
        onDismiss={handleDismiss}
        onSelectKeep={setKeepIndexForPair}
        onLoadMore={handleLoadMoreDuplicates}
        onLoadAll={handleLoadAllDuplicates}
        onRetry={() => {
          void refetchPairs();
        }}
      />

      <AnimatePresence>
        {merging && (
          <MergePreview
            pair={merging}
            keepIndex={keepIndex[merging.id] ?? 0}
            onClose={() => setMerging(null)}
            onConfirm={handleMergeConfirm}
            confirming={confirming}
          />
        )}
      </AnimatePresence>

      {canDelete && (
        <ConfirmAlertDialog
          open={pairDelete.target !== null}
          onOpenChange={(open) => {
            if (!open && !pairDelete.deleting) pairDelete.setTarget(null);
          }}
          onConfirm={(reason) => pairDelete.confirmDelete(reason)}
          title={t("contacts.deleteConfirmTitle")}
          description={
            deleteName
              ? t("contacts.deleteConfirmDescription", { name: deleteName })
              : t("contacts.deleteConfirmDescriptionDefault")
          }
          confirmLabel={t("common.delete")}
          destructive
          optionalReason={{
            label: t("contacts.deletionReasonLabel"),
            placeholder: t("contacts.deletionReasonPlaceholder"),
          }}
        />
      )}
    </>
  );
}

export default DuplicateDetection;
