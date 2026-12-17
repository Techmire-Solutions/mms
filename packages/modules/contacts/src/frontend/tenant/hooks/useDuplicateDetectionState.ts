import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiContract } from "@mms/fe-core/api/tsRest";
import { invalidateContactsQueries } from "./invalidateContactsQueries.js";
import type {
  AppTranslationKey,
  Contact,
  ContactsDuplicatePairsPageResult,
  ContactsDuplicateTierCounts,
} from "@mms/contracts";
import { useContactConfig } from "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext";
import { useTranslation } from "@mms/fe-core/i18n";
import { useContactsDuplicatePairs } from "./useContactsAnalyticsQueries.js";
import { notify } from "@mms/fe-core/notify";
import { reportClientError } from "@mms/fe-core/reporting/clientErrorReporting";
import type { DuplicatePair } from "../lib/duplicateDetectionTypes";
import { recordDuplicateMergeSurvivor } from "../lib/duplicateMergeSurvivors";
import {
  extractMergeErrorMessage,
  fetchDuplicatePairPages,
  remapDuplicatePairsAfterMerge,
} from "../lib/duplicateBatchMerge";
import {
  adjustDuplicateTierCounts,
  buildMergedContactWritePayload,
  computeDuplicateTierCounts,
  filterDuplicatePairs,
  mapDuplicatePairToViewModel,
  type DuplicateTierFilter,
} from "../lib/duplicatePairsFilter";
import {
  adjustContactsMetricsCache,
  runDuplicateBatchMergeFlow,
  syncDuplicatesPage1QueryCache,
  type DuplicateMergeFn,
} from "./duplicateDetectionCacheSync.js";

export type { DuplicateTierFilter };

const DUP_PAGE_LIMIT = 100;
const MAX_LOAD_ALL_PAGES = 50;

export function useDuplicateDetectionState({ onMerge }: { onMerge: DuplicateMergeFn }) {
  const { prefs, fieldConfigVersion } = useContactConfig();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [dupPage, setDupPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<DuplicateTierFilter>("all");

  const {
    data,
    isLoading: pairsLoading,
    isFetching: pairsFetching,
    isError: pairsError,
    isSuccess: pairsSuccess,
    refetch: refetchPairs,
  } = useContactsDuplicatePairs({ page: dupPage, limit: DUP_PAGE_LIMIT });

  const serverPairs = (data as { body?: ContactsDuplicatePairsPageResult } | undefined)?.body;
  const [dismissedPairIds, setDismissedPairIds] = useState<Set<string>>(new Set());
  const [mergedPairIds, setMergedPairIds] = useState<Set<string>>(new Set());
  const [totalMergedCount, setTotalMergedCount] = useState(0);
  // Contacts that survived this session's merges: a person listed three times is two merges
  // into one contact, so "72 pairs" can honestly end as "48 merged into 24 contacts".
  const [survivorIds, setSurvivorIds] = useState<ReadonlySet<string>>(new Set());
  const recordMerge = (keepId: string | number, otherId: string | number): void => {
    setTotalMergedCount((count) => count + 1);
    setSurvivorIds((prev) => recordDuplicateMergeSurvivor(prev, keepId, otherId));
  };
  const [keepIndex, setKeepIndex] = useState<Record<string, number>>({});
  const [merging, setMerging] = useState<DuplicatePair | null>(null);
  const [loadedPairs, setLoadedPairs] = useState<DuplicatePair[]>(() =>
    serverPairs?.pairs ? serverPairs.pairs.map((pair) => mapDuplicatePairToViewModel(pair, t)) : [],
  );
  const [serverTotalOverride, setServerTotalOverride] = useState<number | null>(null);
  const [serverTierCountsOverride, setServerTierCountsOverride] =
    useState<ContactsDuplicateTierCounts | null>(null);
  const [hasMoreOverride, setHasMoreOverride] = useState<boolean | null>(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [batchMerging, setBatchMerging] = useState(false);
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);
  const [mergeAllMerging, setMergeAllMerging] = useState(false);
  const [mergeAllConfirmOpen, setMergeAllConfirmOpen] = useState(false);

  const mutationInFlight = confirming || batchMerging || mergeAllMerging;
  const [prevServerPairs, setPrevServerPairs] = useState(serverPairs);
  const [prevDupPage, setPrevDupPage] = useState(dupPage);
  if (!mutationInFlight && (prevServerPairs !== serverPairs || prevDupPage !== dupPage)) {
    setPrevServerPairs(serverPairs);
    setPrevDupPage(dupPage);
    if (serverPairs?.pairs) {
      setServerTotalOverride(null);
      setServerTierCountsOverride(null);
      setHasMoreOverride(null);
      const mappedPairs = serverPairs.pairs.map((pair) => mapDuplicatePairToViewModel(pair, t));
      setLoadedPairs((prev) => {
        if (dupPage <= 1) return mappedPairs;
        const byId = new Map(prev.map((previousPair) => [previousPair.id, previousPair]));
        for (const mappedPair of mappedPairs) byId.set(mappedPair.id, mappedPair);
        return [...byId.values()];
      });
    }
  }

  const detectedPairs: DuplicatePair[] = pairsError
    ? []
    : pairsSuccess || loadedPairs.length > 0
      ? loadedPairs
      : [];
  const hasMore = hasMoreOverride ?? Boolean(serverPairs?.hasMore);
  const totalPairs = serverTotalOverride ?? serverPairs?.total ?? detectedPairs.length;
  const unhandledPairs = detectedPairs.filter(
    (pair) => !dismissedPairIds.has(pair.id) && !mergedPairIds.has(pair.id),
  );
  const localTierCounts = computeDuplicateTierCounts(unhandledPairs, prefs);
  const tierCounts = hasMore
    ? (serverTierCountsOverride ?? serverPairs?.tierCounts ?? localTierCounts)
    : localTierCounts;
  const activePairs = filterDuplicatePairs(unhandledPairs, tierFilter, searchQuery, prefs);
  const selectActive = (pairs: readonly DuplicatePair[]): DuplicatePair[] =>
    filterDuplicatePairs(
      pairs.filter((pair) => !dismissedPairIds.has(pair.id)),
      tierFilter,
      searchQuery,
      prefs,
    );
  const selectHighConfidence = (pairs: readonly DuplicatePair[]): DuplicatePair[] =>
    pairs.filter(
      (pair) => pair.confidence >= 95 || (pair.confidence >= 0.95 && pair.confidence <= 1),
    );
  const highConfidencePairs = selectHighConfidence(activePairs);

  const applyResolvedPairs = (
    nextPairs: DuplicatePair[],
    removedPairs: readonly DuplicatePair[],
    contactDeletedCount: number,
  ): void => {
    const resolvedCount = Math.max(1, removedPairs.length);
    setLoadedPairs(nextPairs);
    setServerTotalOverride((cur) =>
      Math.max(0, (cur ?? serverPairs?.total ?? loadedPairs.length) - resolvedCount),
    );
    setServerTierCountsOverride((cur) => {
      const base = cur ?? serverPairs?.tierCounts;
      return base ? adjustDuplicateTierCounts(base, removedPairs, prefs) : null;
    });
    adjustContactsMetricsCache(queryClient, {
      totalDelta: -contactDeletedCount,
      duplicateDelta: -resolvedCount,
    });
  };

  const fetchDuplicatesPage = async (
    page: number,
    limit: number,
  ): Promise<ContactsDuplicatePairsPageResult | undefined> => {
    const res = await apiContract.contacts.getDuplicates({ query: { page, limit } });
    return (res as { body?: ContactsDuplicatePairsPageResult }).body;
  };

  const handleLoadMoreDuplicates = () => {
    if (hasMore && !loadingAll) setDupPage((currentPage) => currentPage + 1);
  };

  const handleLoadAllDuplicates = async (): Promise<void> => {
    if (loadingAll || pairsFetching || !hasMore) return;
    setLoadingAll(true);
    try {
      const startPage = Math.max(dupPage + 1, Math.floor(loadedPairs.length / DUP_PAGE_LIMIT) + 1);
      const fetched = await fetchDuplicatePairPages({
        startPage,
        maxPages: MAX_LOAD_ALL_PAGES,
        limit: DUP_PAGE_LIMIT,
        seedPairs: loadedPairs,
        initialTotal: totalPairs,
        fetchPage: fetchDuplicatesPage,
        mapPair: (pair) => mapDuplicatePairToViewModel(pair, t),
      });
      setLoadedPairs(fetched.pairs);
      setServerTotalOverride(fetched.total);
      setServerTierCountsOverride(fetched.tierCounts ?? null);
      setHasMoreOverride(fetched.hasMore);
    } catch (err) {
      notify.error(t("contacts.duplicates.scanFailed"));
      reportClientError(err, { scope: "contacts.duplicate_load_all" });
    } finally {
      setLoadingAll(false);
    }
  };

  const reloadDuplicatePages = async (loadAll = false): Promise<DuplicatePair[]> => {
    const pagesToReload =
      loadAll || !hasMore
        ? MAX_LOAD_ALL_PAGES
        : Math.max(1, Math.ceil(Math.max(loadedPairs.length, DUP_PAGE_LIMIT) / DUP_PAGE_LIMIT));
    const fetched = await fetchDuplicatePairPages({
      startPage: 1,
      maxPages: pagesToReload,
      limit: DUP_PAGE_LIMIT,
      initialTotal: 0,
      fetchPage: fetchDuplicatesPage,
      mapPair: (pair) => mapDuplicatePairToViewModel(pair, t),
    });
    setLoadedPairs(fetched.pairs);
    setMergedPairIds(new Set());
    setServerTotalOverride(fetched.total);
    setServerTierCountsOverride(fetched.tierCounts ?? null);
    setHasMoreOverride(fetched.hasMore);
    syncDuplicatesPage1QueryCache(queryClient, DUP_PAGE_LIMIT, fetched.rawFirstPage);
    if (dupPage !== 1) setDupPage(1);
    return fetched.pairs;
  };

  const resyncDuplicatePagesAfterMutation = async (loadAll = false): Promise<DuplicatePair[]> => {
    invalidateContactsQueries(queryClient, { includeDuplicates: false });
    try {
      return await reloadDuplicatePages(loadAll);
    } catch {
      await refetchPairs();
      return [];
    }
  };

  const executeBatchMerge = async (
    pairsToMerge: readonly DuplicatePair[],
    isBusy: boolean,
    setBusy: (busy: boolean) => void,
    setConfirmOpen: (open: boolean) => void,
    successKey: AppTranslationKey,
    selectPairs: (pairs: readonly DuplicatePair[]) => DuplicatePair[],
  ): Promise<void> => {
    if (isBusy || pairsToMerge.length === 0) return;
    setBusy(true);
    let workingPairs = [...loadedPairs];
    try {
      await runDuplicateBatchMergeFlow({
        pairsToMerge,
        keepIndex,
        fieldConfigVersion,
        onMerge,
        onPairMerged: ({ keepId, otherId, savedSurvivor }) => {
          recordMerge(keepId, otherId);
          const next = remapDuplicatePairsAfterMerge(workingPairs, keepId, otherId, savedSurvivor);
          const nextIds = new Set(next.map((p) => p.id));
          const removed = workingPairs.filter((p) => !nextIds.has(p.id));
          workingPairs = next;
          applyResolvedPairs(next, removed, 1);
        },
        onPairPruned: (pairId) => {
          setMergedPairIds((prev) => new Set(prev).add(pairId));
        },
        reloadAllPairs: async () => {
          const reloaded = await reloadDuplicatePages(true);
          workingPairs = reloaded;
          return reloaded;
        },
        selectPairs,
        queryClient,
        t,
        successKey,
      });
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleBatchMergeHighConfidence = (): Promise<void> =>
    executeBatchMerge(
      highConfidencePairs,
      batchMerging,
      setBatchMerging,
      setBatchConfirmOpen,
      "contacts.duplicates.batchMergeSuccess",
      (pairs) => selectHighConfidence(selectActive(pairs)),
    );

  const handleMergeAll = (): Promise<void> =>
    executeBatchMerge(
      activePairs,
      mergeAllMerging,
      setMergeAllMerging,
      setMergeAllConfirmOpen,
      "contacts.duplicates.mergeAllSuccess",
      selectActive,
    );

  const handleMergeConfirm = async (customMerged?: Contact): Promise<void> => {
    if (!merging || confirming) return;
    const pair = merging;
    const selectedKeepIndex = keepIndex[pair.id] ?? 0;
    const keep = pair.contacts[selectedKeepIndex];
    const other = pair.contacts[1 - selectedKeepIndex];
    const mergedResult = buildMergedContactWritePayload(
      keep,
      other,
      fieldConfigVersion,
      customMerged,
    );
    setConfirming(true);
    try {
      const savedSurvivor = await onMerge(keep.id, other.id, mergedResult, keep.updatedAt, {
        silent: true,
        skipInvalidation: true,
      });
      recordMerge(keep.id, other.id);
      const next = remapDuplicatePairsAfterMerge(
        loadedPairs,
        keep.id,
        other.id,
        savedSurvivor ?? mergedResult,
      );
      const nextIds = new Set(next.map((p) => p.id));
      const removed = loadedPairs.filter((p) => !nextIds.has(p.id));
      applyResolvedPairs(next, removed, 1);
      setMerging(null);
      notify.success(t("contacts.mergeSuccessTitle"), {
        description: t("contacts.mergeSuccessDesc"),
      });
      await resyncDuplicatePagesAfterMutation();
    } catch (err) {
      notify.error(extractMergeErrorMessage(err) || t("contacts.saveFailed"));
      reportClientError(err, { scope: "contacts.duplicate_merge_confirm" });
    } finally {
      setConfirming(false);
    }
  };

  const handleDismiss = async (pairId: string): Promise<void> => {
    const targetPair = loadedPairs.find((p) => p.id === pairId);
    const prevTotal = serverTotalOverride ?? serverPairs?.total ?? loadedPairs.length;
    const prevTiers = serverTierCountsOverride ?? serverPairs?.tierCounts ?? null;
    setDismissedPairIds((prev) => new Set(prev).add(pairId));
    setServerTotalOverride(Math.max(0, prevTotal - 1));
    if (prevTiers && targetPair) {
      setServerTierCountsOverride(adjustDuplicateTierCounts(prevTiers, [targetPair], prefs));
    }
    adjustContactsMetricsCache(queryClient, { duplicateDelta: -1 });
    try {
      await apiContract.contacts.dismissDuplicatePair({ body: { pairId } });
      await resyncDuplicatePagesAfterMutation();
    } catch (err) {
      setDismissedPairIds((prev) => {
        const next = new Set(prev);
        next.delete(pairId);
        return next;
      });
      setServerTotalOverride(prevTotal);
      setServerTierCountsOverride(prevTiers);
      adjustContactsMetricsCache(queryClient, { duplicateDelta: 1 });
      notify.error(t("contacts.saveFailed"));
      reportClientError(err, { scope: "contacts.duplicate_dismiss" });
    }
  };

  const handleContactDeleted = async (_pairId: string, contactId?: string): Promise<void> => {
    if (contactId) {
      const targetKey = String(contactId);
      const removed = loadedPairs.filter((p) => p.contacts.some((c) => String(c.id) === targetKey));
      const next = loadedPairs.filter((p) => !p.contacts.some((c) => String(c.id) === targetKey));
      applyResolvedPairs(next, removed, 1);
    }
    await resyncDuplicatePagesAfterMutation();
  };

  const setKeepIndexForPair = (pairId: string, contactIndex: number): void => {
    setKeepIndex((previousSelection) => ({ ...previousSelection, [pairId]: contactIndex }));
  };

  return {
    prefs,
    pairsLoading,
    pairsFetching,
    pairsError,
    refetchPairs,
    hasMore,
    loadingAll,
    loadedPairsCount: unhandledPairs.length,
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
    totalMerged: totalMergedCount,
    mergedIntoCount: survivorIds.size,
    highConfidenceCount: highConfidencePairs.length,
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
  };
}
