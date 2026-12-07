import { createHash } from "node:crypto";
import type { User } from "@mms/contracts";
import { redisGet, redisSet, redisKeys } from "../../redis/index.js";
import { getRequestTenant } from "../tenantContext.js";

const WIDGET_AGGREGATES_CACHE_TTL_SECONDS = 30;

/**
 * Cache key for a widget-aggregate request.
 *
 * Aggregates are RBAC-filtered per role and depend on the full widget body, so
 * the key covers tenant + collection + role + a hash of the body. Returns null
 * when no tenant is bound (nothing safe to share).
 */
export function widgetAggregatesCacheKey(
  collection: string,
  user: User,
  widgets: unknown,
): string | null {
  const tenant = getRequestTenant()?.trim().toLowerCase();
  if (!tenant) return null;
  const bodyHash = createHash("sha1").update(JSON.stringify(widgets)).digest("hex").slice(0, 16);
  return redisKeys.widgetAggregates(tenant, collection, user.role ?? "user", bodyHash);
}

/** Reads a cached aggregate payload; a corrupt entry is treated as a miss. */
export async function readWidgetAggregatesCache(key: string | null): Promise<unknown | null> {
  if (!key) return null;
  const cached = await redisGet(key);
  if (!cached) return null;
  try {
    return JSON.parse(cached);
  } catch {
    return null;
  }
}

/** Stores a successful aggregate payload for the short shared TTL. */
export async function writeWidgetAggregatesCache(
  key: string | null,
  results: unknown,
): Promise<void> {
  if (!key || !results) return;
  await redisSet(key, JSON.stringify(results), WIDGET_AGGREGATES_CACHE_TTL_SECONDS);
}
