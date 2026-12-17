import { useEffect, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AlertTriangle, Check } from "lucide-react";
import type { ContactPreferences } from "@mms/contracts";
import { Alert, Button, EmptyState } from "@mms/ui";
import { Modal } from "@mms/fe-core/components/Modal";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { useTranslation } from "@mms/fe-core/i18n";
import { ModulePanelSuspenseFallback } from "@mms/fe-core/components/ModulePanelSuspenseFallback";
import { DuplicatePairCard } from "./DuplicatePairCard.js";
import { DuplicateDetectionToolbar } from "./DuplicateDetectionToolbar.js";
import { DuplicateLoadMoreBar, DuplicatePartialLoadBanner } from "./DuplicateDetectionParts.js";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import type { DuplicatePair } from "../lib/duplicateDetectionTypes";
import type { DuplicateTierFilter } from "../hooks/useDuplicateDetectionState";

const VIRTUALIZE_PAIR_THRESHOLD = 30;

export interface DuplicateDetectionModalProps {
  prefs: ContactPreferences;
  pairsLoading: boolean;
  pairsFetching: boolean;
  pairsError: boolean;
  hasMore: boolean;
  loadingAll?: boolean;
  loadedPairsCount?: number;
  activePairs: DuplicatePair[];
  totalPairs: number;
  tierCounts: { all: number; high: number; medium: number; low: number };
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  tierFilter: DuplicateTierFilter;
  setTierFilter: (tier: DuplicateTierFilter) => void;
  keepIndex: Record<string, number>;
  totalMerged: number;
  /** Contacts the merged records collapsed into (fewer than merges when a person repeats). */
  mergedIntoCount: number;
  canWrite: boolean;
  canDelete?: boolean;
  onDeleteContact?: (pair: DuplicatePair, contactIndex: number) => void;
  highConfidenceCount?: number;
  batchMerging?: boolean;
  batchConfirmOpen?: boolean;
  setBatchConfirmOpen?: (open: boolean) => void;
  onBatchMergeConfirm?: () => Promise<void>;
  mergeAllMerging?: boolean;
  mergeAllConfirmOpen?: boolean;
  setMergeAllConfirmOpen?: (open: boolean) => void;
  onMergeAllConfirm?: () => Promise<void>;
  onClose: () => void;
  onMergePair: (pair: DuplicatePair) => void;
  onDismiss: (pairId: string) => void;
  onSelectKeep: (pairId: string, contactIndex: number) => void;
  onLoadMore: () => void;
  onLoadAll?: () => void;
  onRetry: () => void;
}

export function DuplicateDetectionModal({
  prefs,
  pairsLoading,
  pairsFetching,
  pairsError,
  hasMore,
  loadingAll = false,
  loadedPairsCount,
  activePairs,
  totalPairs,
  tierCounts,
  searchQuery,
  setSearchQuery,
  tierFilter,
  setTierFilter,
  keepIndex,
  totalMerged,
  mergedIntoCount,
  canWrite,
  canDelete = false,
  onDeleteContact,
  highConfidenceCount = 0,
  batchMerging = false,
  batchConfirmOpen = false,
  setBatchConfirmOpen,
  onBatchMergeConfirm,
  mergeAllMerging = false,
  mergeAllConfirmOpen = false,
  setMergeAllConfirmOpen,
  onMergeAllConfirm,
  onClose,
  onMergePair,
  onDismiss,
  onSelectKeep,
  onLoadMore,
  onLoadAll,
  onRetry,
}: DuplicateDetectionModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const listScrollRef = useRef<HTMLDivElement | null>(null);

  // Rule: lists > 30 items are virtualized. "Load more" appends 50 pairs at a
  // time, and each pair card is heavy — render only the visible window.
  const isVirtualized = activePairs.length > VIRTUALIZE_PAIR_THRESHOLD;
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual is not React-Compiler-compatible (upstream); this component intentionally stays uncompiled.
  const pairVirtualizer = useVirtualizer({
    count: activePairs.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => 280,
    overscan: 4,
    enabled: isVirtualized,
  });
  const virtualPairs = isVirtualized ? pairVirtualizer.getVirtualItems() : [];

  const renderPair = (pair: DuplicatePair) => (
    <div key={pair.id} data-pair-id={pair.id}>
      <DuplicatePairCard
        pair={pair}
        prefs={prefs}
        selectedKeepIndex={keepIndex[pair.id] ?? 0}
        canWrite={canWrite}
        canDelete={canDelete}
        onMerge={() => onMergePair(pair)}
        onDismiss={() => onDismiss(pair.id)}
        onSelectKeep={(contactIndex) => onSelectKeep(pair.id, contactIndex)}
        onDeleteContact={
          onDeleteContact ? (contactIndex) => onDeleteContact(pair, contactIndex) : undefined
        }
        t={t}
      />
    </div>
  );

  useEffect(() => {
    if ((searchQuery.trim().length > 0 || tierFilter !== "all") && hasMore && !pairsFetching) {
      onLoadMore();
    }
  }, [searchQuery, tierFilter, hasMore, pairsFetching, onLoadMore]);

  const filterTabs: Array<{ id: DuplicateTierFilter; label: string; count: number }> = [
    { id: "all", label: t("contacts.duplicates.filterAll"), count: tierCounts.all },
    { id: "high", label: t("contacts.duplicates.filterHigh"), count: tierCounts.high },
    { id: "medium", label: t("contacts.duplicates.filterMedium"), count: tierCounts.medium },
    { id: "low", label: t("contacts.duplicates.filterLow"), count: tierCounts.low },
  ];

  const effectiveLoadedCount = loadedPairsCount ?? tierCounts.all;
  const isPartialLoad = hasMore && effectiveLoadedCount < totalPairs;
  const remainingCount = Math.max(totalPairs - effectiveLoadedCount, 0);
  const modalSubtitle = isPartialLoad
    ? t("contacts.duplicates.potentialFoundLoaded", {
        total: totalPairs,
        loaded: effectiveLoadedCount,
      })
    : t("contacts.duplicates.potentialFound", { count: totalPairs });
  const mergeConfirmTitle = t(
    isPartialLoad
      ? "contacts.duplicates.mergeLoadedConfirmTitle"
      : "contacts.duplicates.mergeAllConfirmTitle",
  );
  const mergeConfirmDescription = isPartialLoad
    ? t("contacts.duplicates.mergeLoadedConfirmDescription", {
        count: activePairs.length,
        total: totalPairs,
      })
    : t("contacts.duplicates.mergeAllConfirmDescription", { count: activePairs.length });

  return (
    <>
      <Modal
        open={true}
        onClose={onClose}
        title={t("contacts.duplicates.title")}
        subtitle={modalSubtitle}
        icon={AlertTriangle}
        size="lg"
        footer={
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="min-h-11 px-4 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors bg-transparent hover:bg-muted"
          >
            {t("common.close")}
          </Button>
        }
      >
        <div className="space-y-4">
          {totalMerged > 0 && (
            <Alert
              tone="success"
              density="compact"
              icon={Check}
              description={t("contacts.duplicates.countMerged", {
                count: totalMerged,
                kept: mergedIntoCount,
              })}
            />
          )}

          {!canWrite && activePairs.length > 0 && (
            <Alert
              tone="warning"
              density="compact"
              description={t("contacts.duplicatesReadOnly")}
            />
          )}

          <DuplicateDetectionToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            tierFilter={tierFilter}
            onTierFilterChange={setTierFilter}
            filterTabs={filterTabs}
            searchPlaceholder={t("contacts.duplicates.searchPlaceholder")}
            canWrite={canWrite}
            highConfidenceCount={highConfidenceCount}
            batchMerging={batchMerging}
            onBatchMergeClick={setBatchConfirmOpen ? () => setBatchConfirmOpen(true) : undefined}
            activePairsCount={activePairs.length}
            isPartialLoad={isPartialLoad}
            mergeAllMerging={mergeAllMerging}
            onMergeAllClick={
              setMergeAllConfirmOpen ? () => setMergeAllConfirmOpen(true) : undefined
            }
          />

          {isPartialLoad && !pairsError && (
            <DuplicatePartialLoadBanner
              loadedCount={effectiveLoadedCount}
              totalCount={totalPairs}
              remainingCount={remainingCount}
              loadingAll={loadingAll}
              pairsFetching={pairsFetching}
              onLoadAll={onLoadAll}
            />
          )}

          {pairsError ? (
            <ErrorState
              title={t("contacts.duplicates.scanFailed")}
              description={t("contacts.duplicates.scanFailedHint")}
              onRetry={onRetry}
            />
          ) : pairsLoading ? (
            <ModulePanelSuspenseFallback spinnerClassName="h-8 w-8" />
          ) : activePairs.length === 0 ? (
            <EmptyState
              title={t("contacts.duplicates.allResolved")}
              description={t("contacts.duplicates.listClean")}
              icon={Check}
            />
          ) : (
            <>
              {isVirtualized ? (
                <div ref={listScrollRef} className="max-h-dialog-scroll overflow-y-auto pe-1">
                  <div
                    style={{ height: pairVirtualizer.getTotalSize(), position: "relative" }}
                    data-testid="duplicate-pairs-virtual-window"
                  >
                    {virtualPairs.map((virtualRow) => {
                      const pair = activePairs[virtualRow.index];
                      if (!pair) return null;
                      return (
                        <div
                          key={pair.id}
                          data-index={virtualRow.index}
                          ref={pairVirtualizer.measureElement}
                          style={{
                            position: "absolute",
                            top: 0,
                            insetInlineStart: 0,
                            width: "100%",
                            transform: `translateY(${virtualRow.start}px)`,
                            paddingBottom: 12,
                          }}
                        >
                          {renderPair(pair)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                activePairs.map(renderPair)
              )}
            </>
          )}

          {hasMore && !pairsError && (
            <DuplicateLoadMoreBar
              remainingCount={remainingCount}
              pairsFetching={pairsFetching}
              loadingAll={loadingAll}
              onLoadMore={onLoadMore}
              onLoadAll={onLoadAll}
            />
          )}
        </div>
      </Modal>

      {setBatchConfirmOpen && onBatchMergeConfirm && (
        <ConfirmAlertDialog
          open={Boolean(batchConfirmOpen)}
          onOpenChange={setBatchConfirmOpen}
          onConfirm={onBatchMergeConfirm}
          title={t("contacts.duplicates.batchMergeConfirmTitle")}
          description={t("contacts.duplicates.batchMergeConfirmDescription", {
            count: highConfidenceCount,
          })}
          confirmLabel={t("contacts.duplicates.merge")}
        />
      )}
      {setMergeAllConfirmOpen && onMergeAllConfirm && (
        <ConfirmAlertDialog
          open={Boolean(mergeAllConfirmOpen)}
          onOpenChange={setMergeAllConfirmOpen}
          onConfirm={onMergeAllConfirm}
          title={mergeConfirmTitle}
          description={mergeConfirmDescription}
          confirmLabel={t("contacts.duplicates.merge")}
        />
      )}
    </>
  );
}
