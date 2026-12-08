import {
  getDuplicateConfidenceBadgeStyle,
  type ContactDuplicatePair,
} from "./contactDuplicateUtils.js";
import type { ContactPreferences } from "./contactTypes.js";
import { LIST_PAGE_MAX_LIMIT } from "../core/apiSchemas.js";
import { paginateArray } from "../core/utils.js";

export interface ContactsDuplicateTierCounts {
  all: number;
  high: number;
  medium: number;
  low: number;
}

export interface ContactsDuplicatePairsPageResult {
  pairs: ContactDuplicatePair[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  tierCounts?: ContactsDuplicateTierCounts;
}

export function computeContactDuplicateTierCounts(
  pairs: ReadonlyArray<{ confidence: number }>,
  prefs: Partial<ContactPreferences> = {},
): ContactsDuplicateTierCounts {
  let high = 0;
  let medium = 0;
  let low = 0;
  for (const pair of pairs) {
    const { labelTier } = getDuplicateConfidenceBadgeStyle(pair.confidence, prefs);
    if (labelTier === "high") high += 1;
    else if (labelTier === "medium") medium += 1;
    else low += 1;
  }
  return { all: pairs.length, high, medium, low };
}

/** Paginates duplicate pair results (server-side directory). */
export function paginateContactDuplicatePairs(
  pairs: ContactDuplicatePair[],
  page = 1,
  limit = 50,
  prefs?: Partial<ContactPreferences> | null,
): ContactsDuplicatePairsPageResult {
  const result = paginateArray(pairs, page, limit, LIST_PAGE_MAX_LIMIT);
  return {
    pairs: result.items,
    total: result.total,
    page: result.page,
    limit: result.limit,
    hasMore: result.hasMore,
    tierCounts: computeContactDuplicateTierCounts(pairs, prefs ?? {}),
  };
}
