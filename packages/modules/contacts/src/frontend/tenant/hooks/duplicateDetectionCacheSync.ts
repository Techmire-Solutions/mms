import type { QueryClient } from "@tanstack/react-query";
import { apiJson } from "@mms/fe-core/api/client";
import { notify } from "@mms/fe-core/notify";
import { reportClientError } from "@mms/fe-core/reporting/clientErrorReporting";
import type {
  AppTranslationKey,
  Contact,
  ContactsCommandMetricsSnapshot,
  ContactsDuplicatePairsPageResult,
} from "@mms/contracts";
import { CONTACTS_DUPLICATES_QUERY_KEY, CONTACTS_METRICS_QUERY_KEY } from "./contactsQueryKeys.js";
import { invalidateContactsQueries } from "./invalidateContactsQueries.js";
import type { DuplicatePair } from "../lib/duplicateDetectionTypes";
import {
  runBatchMerge,
  runBatchMergeRounds,
  type BatchPairMergedEvent,
} from "../lib/duplicateBatchMerge";
import { buildMergedContactWritePayload } from "../lib/duplicatePairsFilter";

export type DuplicateMergeFn = (
  keepId: string | number,
  deleteId: string | number,
  mergedData: Contact,
  keepUpdatedAt?: string,
  options?: { silent?: boolean; skipInvalidation?: boolean },
) => Promise<Contact | void>;

/**
 * Optimistically adjusts cached Contacts KPI metrics (`total`, `duplicatePairCount`)
 * so background metric cards update immediately on merge, dismiss, or pair-contact delete.
 */
export function adjustContactsMetricsCache(
  queryClient: QueryClient,
  deltas: { totalDelta?: number; duplicateDelta?: number },
): void {
  const totalDelta = deltas.totalDelta ?? 0;
  const duplicateDelta = deltas.duplicateDelta ?? 0;
  if (totalDelta === 0 && duplicateDelta === 0) return;

  queryClient.setQueriesData<Partial<ContactsCommandMetricsSnapshot>>(
    { queryKey: CONTACTS_METRICS_QUERY_KEY },
    (prev) => {
      if (!prev || typeof prev !== "object") return prev;
      return {
        ...prev,
        ...(typeof prev.total === "number" ? { total: Math.max(0, prev.total + totalDelta) } : {}),
        ...(typeof prev.duplicatePairCount === "number"
          ? { duplicatePairCount: Math.max(0, prev.duplicatePairCount + duplicateDelta) }
          : {}),
      };
    },
  );
}

/**
 * Writes freshly reloaded Page-1 duplicate pairs directly into React Query's cache
 * so closing and reopening the modal never flashes stale pre-merge counts.
 */
export function syncDuplicatesPage1QueryCache(
  queryClient: QueryClient,
  limit: number,
  page1Body: ContactsDuplicatePairsPageResult | undefined,
): void {
  if (!page1Body) return;
  queryClient.setQueryData([...CONTACTS_DUPLICATES_QUERY_KEY, 1, limit], (existing: unknown) => {
    if (existing && typeof existing === "object" && "body" in existing) {
      return { ...(existing as Record<string, unknown>), status: 200, body: page1Body };
    }
    return { status: 200, body: page1Body };
  });
}

export async function runDuplicateBatchMergeFlow(options: {
  pairsToMerge: readonly DuplicatePair[];
  keepIndex: Readonly<Record<string, number>>;
  fieldConfigVersion: number | string;
  onMerge: DuplicateMergeFn;
  onPairMerged: (event: BatchPairMergedEvent) => void;
  onPairPruned: (pairId: string) => void;
  reloadAllPairs: () => Promise<DuplicatePair[]>;
  selectPairs: (pairs: readonly DuplicatePair[]) => DuplicatePair[];
  queryClient: QueryClient;
  t: (key: AppTranslationKey, params?: Record<string, string | number>) => string;
  successKey: AppTranslationKey;
}): Promise<void> {
  const result = await runBatchMergeRounds({
    initialPairs: options.pairsToMerge,
    mergeRound: async (pairs) =>
      runBatchMerge(
        pairs,
        options.keepIndex,
        async (keep, other) => {
          const payload = buildMergedContactWritePayload(keep, other, options.fieldConfigVersion);
          return options.onMerge(keep.id, other.id, payload, keep.updatedAt, {
            silent: true,
            skipInvalidation: true,
          });
        },
        (error) => reportClientError(error, { scope: "contacts.duplicate_batch_merge" }),
        {
          refreshContact: async (contactId) => {
            try {
              const res = await apiJson<{ contact?: Contact }>(
                `/api/contacts/${encodeURIComponent(contactId)}`,
              );
              return res.contact ?? null;
            } catch {
              return null;
            }
          },
          onPairMerged: options.onPairMerged,
          onPairPruned: (pair) => options.onPairPruned(pair.id),
        },
      ),
    reloadPairs: async () => {
      try {
        return options.selectPairs(await options.reloadAllPairs());
      } catch {
        return [];
      }
    },
  });

  if (result.merged > 0 || result.skippedAlreadyMerged > 0) {
    invalidateContactsQueries(options.queryClient, { includeDuplicates: false });
  }
  if (result.failed === 0) {
    notify.success(options.t(options.successKey, { count: result.merged }));
  } else {
    const firstError = result.failures[0]?.message;
    const attemptedTotal = result.merged + result.failed;
    notify.warning(
      firstError
        ? options.t("contacts.duplicates.batchMergePartialDetail", {
            merged: result.merged,
            total: attemptedTotal,
            failed: result.failed,
            error: firstError,
          })
        : options.t("contacts.duplicates.batchMergePartial", {
            merged: result.merged,
            total: attemptedTotal,
            failed: result.failed,
          }),
    );
  }
}
