import type {
  Contact,
  ContactsDuplicatePairsPageResult,
  ContactsDuplicateTierCounts,
} from "@mms/contracts";
import { isConflictError as isApiConflictError } from "@mms/fe-core/api/contractError";

export interface BatchMergePair {
  id: string;
  confidence?: number;
  contacts: [Contact, Contact];
}

export interface BatchMergeFailure {
  pairId: string;
  message: string;
}

export interface BatchMergeResult {
  merged: number;
  /** Real merge errors (not transitive pairs already resolved by an earlier merge). */
  failed: number;
  /** Pairs pruned because both contacts had already been merged into the same survivor. */
  skippedAlreadyMerged: number;
  /** All pair IDs resolved (both directly merged and pruned transitive pairs). */
  mergedPairIds: string[];
  /** Error details for each pair that failed to merge. */
  failures: BatchMergeFailure[];
}

/** Extracts a concise, user-readable message from an unknown merge error. */
export function extractMergeErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const obj = error as {
      message?: unknown;
      details?: { issues?: Array<{ path?: string; message?: string }> };
      body?: {
        message?: unknown;
        error?: unknown;
        details?: { issues?: Array<{ path?: string; message?: string }> };
      };
    };
    const firstIssue = obj.body?.details?.issues?.[0] ?? obj.details?.issues?.[0];
    if (firstIssue?.message) {
      return firstIssue.path && firstIssue.path !== "(root)"
        ? `${firstIssue.path}: ${firstIssue.message}`
        : firstIssue.message;
    }
    if (typeof obj.body?.message === "string" && obj.body.message.trim()) {
      return obj.body.message.trim();
    }
    if (typeof obj.body?.error === "string" && obj.body.error.trim()) {
      return obj.body.error.trim();
    }
    if (typeof obj.message === "string" && obj.message.trim()) {
      return obj.message.trim();
    }
  }
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  return "Merge failed";
}

function resolveCanonicalContactId(id: string, mergedInto: ReadonlyMap<string, string>): string {
  let current = id;
  const visited = new Set<string>();
  while (mergedInto.has(current) && !visited.has(current)) {
    visited.add(current);
    const next = mergedInto.get(current);
    if (!next) break;
    current = next;
  }
  return current;
}

/**
 * Remaps or prunes remaining duplicate pairs after `deleteId` is merged into `keepId`.
 */
export function remapDuplicatePairsAfterMerge<T extends BatchMergePair>(
  pairs: readonly T[],
  keepId: string | number,
  deleteId: string | number,
  updatedSurvivor?: Contact,
): T[] {
  const keepKey = String(keepId);
  const deleteKey = String(deleteId);

  let survivorContact = updatedSurvivor;
  if (!survivorContact) {
    for (const pair of pairs) {
      for (const c of pair.contacts) {
        if (String(c.id) === keepKey) {
          survivorContact = c;
          break;
        }
      }
      if (survivorContact) break;
    }
  }

  const deduped = new Map<string, T>();
  for (const pair of pairs) {
    const [rawA, rawB] = pair.contacts;
    const mapContact = (c: Contact): Contact => {
      const cid = String(c.id);
      if (cid === deleteKey) return survivorContact ?? c;
      if (cid === keepKey && survivorContact) return survivorContact;
      return c;
    };

    const nextA = mapContact(rawA);
    const nextB = mapContact(rawB);
    const idA = String(nextA.id);
    const idB = String(nextB.id);
    if (idA === idB || idA === deleteKey || idB === deleteKey) continue;

    const unorderedKey = idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
    const remapped: T = { ...pair, contacts: [nextA, nextB] };
    const existing = deduped.get(unorderedKey);
    if (!existing || (remapped.confidence ?? 0) > (existing.confidence ?? 0)) {
      deduped.set(unorderedKey, remapped);
    }
  }

  return [...deduped.values()];
}

export interface BatchPairMergedEvent {
  pair: BatchMergePair;
  keepId: string;
  otherId: string;
  savedSurvivor?: Contact;
}

export interface RunBatchMergeOptions {
  sleep?: (ms: number) => Promise<void>;
  /** Fetches a fresh contact snapshot when a 409 stale-version conflict occurs. */
  refreshContact?: (contactId: string) => Promise<Contact | null | undefined>;
  /** Invoked immediately after each pair merges so UI counts update live. */
  onPairMerged?: (event: BatchPairMergedEvent) => void;
  /** Invoked when a pair is pruned as already merged/deleted. */
  onPairPruned?: (pair: BatchMergePair) => void;
}

function isMergeConflictError(error: unknown): boolean {
  if (isApiConflictError(error)) return true;
  if (typeof error !== "object" || error === null) return false;
  const obj = error as { statusCode?: unknown; type?: unknown; body?: { type?: unknown } };
  return obj.statusCode === 409 || obj.type === "conflict" || obj.body?.type === "conflict";
}

function isMissingDeleteContactError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const obj = error as { status?: unknown; statusCode?: unknown; body?: { type?: unknown } };
  const is404 = obj.status === 404 || obj.statusCode === 404 || obj.body?.type === "not_found";
  return is404 && /delete contact not found/i.test(extractMergeErrorMessage(error));
}

const DEFAULT_RATE_LIMIT_DELAY_MS = 5_000;
const MIN_RATE_LIMIT_DELAY_MS = 1_000;
const MAX_RATE_LIMIT_DELAY_MS = 65_000;
const MAX_RATE_LIMIT_RETRIES = 2;
const MAX_CONFLICT_REFRESHES = 2;

function getRateLimitDelayMs(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const err = error as { status?: unknown; type?: unknown; retryAfterSeconds?: unknown };
  if (err.status !== 429 && err.type !== "rate_limit_exceeded") return null;
  const seconds = typeof err.retryAfterSeconds === "number" ? err.retryAfterSeconds : NaN;
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_RATE_LIMIT_DELAY_MS;
  return Math.min(Math.max(seconds * 1_000, MIN_RATE_LIMIT_DELAY_MS), MAX_RATE_LIMIT_DELAY_MS);
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Merges duplicate pairs sequentially with union-find contact remapping, independent
 * 429 rate-limit backoff + 409 stale-version refresh recovery, and live per-pair callbacks.
 */
export async function runBatchMerge(
  pairs: readonly BatchMergePair[],
  keepIndex: Readonly<Record<string, number>>,
  onMergePair: (keep: Contact, other: Contact, pair: BatchMergePair) => Promise<Contact | void>,
  onPairError?: (error: unknown, pair: BatchMergePair) => void,
  options?: RunBatchMergeOptions,
): Promise<BatchMergeResult> {
  const sleep = options?.sleep ?? defaultSleep;
  let merged = 0;
  let failed = 0;
  let skippedAlreadyMerged = 0;
  const mergedPairIds: string[] = [];
  const failures: BatchMergeFailure[] = [];
  const mergedInto = new Map<string, string>();
  const latestContacts = new Map<string, Contact>();

  for (const pair of pairs) {
    for (const c of pair.contacts) {
      const cid = String(c.id);
      if (!latestContacts.has(cid)) latestContacts.set(cid, c);
    }
  }

  for (const pair of pairs) {
    const selectedKeepIndex = keepIndex[pair.id] ?? 0;
    const rawKeep = pair.contacts[selectedKeepIndex];
    const rawOther = pair.contacts[1 - selectedKeepIndex];
    const keepId = resolveCanonicalContactId(String(rawKeep.id), mergedInto);
    const otherId = resolveCanonicalContactId(String(rawOther.id), mergedInto);

    if (keepId === otherId) {
      skippedAlreadyMerged += 1;
      mergedPairIds.push(pair.id);
      options?.onPairPruned?.(pair);
      continue;
    }

    let keepContact = latestContacts.get(keepId) ?? rawKeep;
    let otherContact = latestContacts.get(otherId) ?? rawOther;
    let rateLimitRetries = 0;
    let conflictRefreshes = 0;

    try {
      let savedSurvivor: Contact | void = undefined;
      let alreadyDeleted = false;
      while (true) {
        try {
          savedSurvivor = await onMergePair(keepContact, otherContact, pair);
          break;
        } catch (attemptError) {
          if (isMissingDeleteContactError(attemptError)) {
            alreadyDeleted = true;
            break;
          }
          const retryDelayMs = getRateLimitDelayMs(attemptError);
          if (retryDelayMs !== null && rateLimitRetries < MAX_RATE_LIMIT_RETRIES) {
            rateLimitRetries += 1;
            await sleep(retryDelayMs);
            continue;
          }
          if (
            isMergeConflictError(attemptError) &&
            options?.refreshContact &&
            conflictRefreshes < MAX_CONFLICT_REFRESHES
          ) {
            conflictRefreshes += 1;
            const [freshKeep, freshOther] = await Promise.all([
              options.refreshContact(keepId),
              options.refreshContact(otherId),
            ]);
            if (!freshKeep) throw attemptError;
            latestContacts.set(keepId, freshKeep);
            keepContact = freshKeep;
            if (freshOther) {
              latestContacts.set(otherId, freshOther);
              otherContact = freshOther;
            }
            continue;
          }
          throw attemptError;
        }
      }

      if (alreadyDeleted) {
        skippedAlreadyMerged += 1;
        mergedPairIds.push(pair.id);
        options?.onPairPruned?.(pair);
        continue;
      }

      mergedInto.set(otherId, keepId);
      if (savedSurvivor) latestContacts.set(keepId, savedSurvivor);
      merged += 1;
      mergedPairIds.push(pair.id);
      options?.onPairMerged?.({
        pair,
        keepId,
        otherId,
        savedSurvivor: savedSurvivor ?? undefined,
      });
    } catch (error) {
      failed += 1;
      failures.push({ pairId: pair.id, message: extractMergeErrorMessage(error) });
      onPairError?.(error, pair);
    }
  }

  return { merged, failed, skippedAlreadyMerged, mergedPairIds, failures };
}

/** Repeats batch merges across reloaded pages until no mergeable pairs remain. */
export async function runBatchMergeRounds<T extends BatchMergePair>(options: {
  initialPairs: readonly T[];
  mergeRound: (pairs: readonly T[]) => Promise<BatchMergeResult>;
  reloadPairs: () => Promise<readonly T[]>;
  maxRounds?: number;
}): Promise<BatchMergeResult> {
  const total: BatchMergeResult = {
    merged: 0,
    failed: 0,
    skippedAlreadyMerged: 0,
    mergedPairIds: [],
    failures: [],
  };
  const maxRounds = options.maxRounds ?? 20;
  const failedIds = new Set<string>();
  let pairs = options.initialPairs;
  for (let round = 0; round < maxRounds && pairs.length > 0; round += 1) {
    const result = await options.mergeRound(pairs);
    total.merged += result.merged;
    total.skippedAlreadyMerged += result.skippedAlreadyMerged;
    total.mergedPairIds.push(...result.mergedPairIds);
    for (const failure of result.failures) {
      if (failedIds.has(failure.pairId)) continue;
      failedIds.add(failure.pairId);
      total.failures.push(failure);
    }
    if (result.merged === 0) break;
    pairs = (await options.reloadPairs()).filter((pair) => !failedIds.has(pair.id));
  }
  total.failed = total.failures.length;
  return total;
}

/** Fetches sequential duplicate-pair pages starting at `startPage`, merging into `seedPairs`. */
export async function fetchDuplicatePairPages<T extends { id: string }>(options: {
  startPage: number;
  maxPages: number;
  limit: number;
  seedPairs?: readonly T[];
  initialTotal: number;
  fetchPage: (page: number, limit: number) => Promise<ContactsDuplicatePairsPageResult | undefined>;
  mapPair: (pair: ContactsDuplicatePairsPageResult["pairs"][number]) => T;
}): Promise<{
  pairs: T[];
  rawFirstPage?: ContactsDuplicatePairsPageResult;
  total: number;
  hasMore: boolean;
  tierCounts?: ContactsDuplicateTierCounts;
}> {
  const byId = new Map<string, T>((options.seedPairs ?? []).map((p) => [p.id, p]));
  let total = options.initialTotal;
  let hasMore = true;
  let page = options.startPage;
  let tierCounts: ContactsDuplicateTierCounts | undefined;
  let rawFirstPage: ContactsDuplicatePairsPageResult | undefined;

  for (let i = 0; i < options.maxPages && hasMore; i += 1) {
    const body = await options.fetchPage(page, options.limit);
    if (!body || !Array.isArray(body.pairs)) {
      hasMore = false;
      break;
    }
    if (page === 1 && !rawFirstPage) rawFirstPage = body;
    for (const pair of body.pairs) {
      byId.set(pair.id, options.mapPair(pair));
    }
    total = body.total;
    if (body.tierCounts) tierCounts = body.tierCounts;
    hasMore = Boolean(body.hasMore) && body.pairs.length > 0;
    page += 1;
  }

  return { pairs: [...byId.values()], rawFirstPage, total, hasMore, tierCounts };
}
