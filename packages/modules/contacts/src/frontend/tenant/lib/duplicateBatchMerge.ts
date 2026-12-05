import type { Contact, ContactsDuplicatePairsPageResult } from "@mms/contracts";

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
 *
 * - Pairs touching `deleteId` are remapped onto `updatedSurvivor` (or the surviving `keepId` record).
 * - Pairs touching `keepId` receive the refreshed `updatedSurvivor` snapshot (preventing stale 409s).
 * - Self-pairs (`keepId === keepId`) are dropped.
 * - Duplicate unordered pairs created by remapping (e.g., `A ↔ C` and `B ↔ C` after `B → A`)
 *   collapse to a single pair keeping the highest confidence.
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

    if (idA === idB) continue;
    // If deleteId could not be remapped because no survivor snapshot existed, drop the stale pair.
    if (idA === deleteKey || idB === deleteKey) continue;

    const unorderedKey = idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
    const remapped: T = { ...pair, contacts: [nextA, nextB] };
    const existing = deduped.get(unorderedKey);
    if (!existing || (remapped.confidence ?? 0) > (existing.confidence ?? 0)) {
      deduped.set(unorderedKey, remapped);
    }
  }

  return [...deduped.values()];
}

export interface RunBatchMergeOptions {
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_RATE_LIMIT_DELAY_MS = 5_000;
const MIN_RATE_LIMIT_DELAY_MS = 1_000;
const MAX_RATE_LIMIT_DELAY_MS = 65_000;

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
 * Merges duplicate pairs sequentially with union-find contact remapping.
 *
 * When 3+ contacts share duplicate pairs (e.g. `A ↔ B`, `A ↔ C`, `B ↔ C`):
 * 1. `A ↔ B` merges `B` into `A` and records `B → A` plus `A`'s refreshed survivor record.
 * 2. `A ↔ C` merges `C` into the refreshed `A` (avoiding stale `updatedAt` 409 conflicts) and records `C → A`.
 * 3. `B ↔ C` resolves both sides to `A` (`A === A`), so it is cleanly pruned as already resolved instead of failing.
 *
 * A single pair error never discards pairs that already merged; failures are collected with clear messages.
 * Transient 429 rate-limit responses wait `Retry-After` and retry the pair once.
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
      if (!latestContacts.has(cid)) {
        latestContacts.set(cid, c);
      }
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
      continue;
    }

    const keepContact = latestContacts.get(keepId) ?? rawKeep;
    const otherContact = latestContacts.get(otherId) ?? rawOther;

    try {
      let savedSurvivor: Contact | void;
      try {
        savedSurvivor = await onMergePair(keepContact, otherContact, pair);
      } catch (firstError) {
        const retryDelayMs = getRateLimitDelayMs(firstError);
        if (retryDelayMs === null) throw firstError;
        await sleep(retryDelayMs);
        savedSurvivor = await onMergePair(keepContact, otherContact, pair);
      }
      mergedInto.set(otherId, keepId);
      if (savedSurvivor) {
        latestContacts.set(keepId, savedSurvivor);
      }
      merged += 1;
      mergedPairIds.push(pair.id);
    } catch (error) {
      failed += 1;
      failures.push({ pairId: pair.id, message: extractMergeErrorMessage(error) });
      onPairError?.(error, pair);
    }
  }

  return { merged, failed, skippedAlreadyMerged, mergedPairIds, failures };
}

/**
 * Repeats batch merges until no mergeable pairs remain. A single round only sees the
 * pairs loaded client-side (paged) and merges can surface new transitive pairs, so after
 * each successful round the full pair list is reloaded and merged again. Stops when a
 * round merges nothing (only failures left) or `maxRounds` is reached.
 */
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
}): Promise<{ pairs: T[]; total: number; hasMore: boolean }> {
  const byId = new Map<string, T>((options.seedPairs ?? []).map((p) => [p.id, p]));
  let total = options.initialTotal;
  let hasMore = true;
  let page = options.startPage;

  for (let i = 0; i < options.maxPages && hasMore; i += 1) {
    const body = await options.fetchPage(page, options.limit);
    if (!body || !Array.isArray(body.pairs)) {
      hasMore = false;
      break;
    }
    for (const pair of body.pairs) {
      byId.set(pair.id, options.mapPair(pair));
    }
    total = body.total;
    hasMore = Boolean(body.hasMore) && body.pairs.length > 0;
    page += 1;
  }

  return { pairs: [...byId.values()], total, hasMore };
}
