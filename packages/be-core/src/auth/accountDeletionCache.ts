import { redisDel, redisSet } from "../redis/index.js";
import { redisGetStrict } from "./authRedisReads.js";

/**
 * Short-TTL cache for the tenant auth guard's "is this faculty account
 * soft-deleted?" probe.
 *
 * The probe used to run on every authenticated API call inside its own
 * `withTenantRead` transaction (`BEGIN` + RLS `set_config` + `SELECT` + `COMMIT`),
 * so a page issuing six requests paid six extra transactions just to learn that
 * nothing was deleted. The flag is written/cleared by the faculty soft-delete and
 * restore use-cases; a cached positive immediately revokes access, a cached
 * negative is bounded by the TTL in case a write path ever misses the clear.
 *
 * Redis is shared across instances, so a delete on one node revokes sessions on
 * every node as soon as the clear lands.
 */
export const ACCOUNT_DELETED_CACHE_TTL_SECONDS = 60;

const ACCOUNT_DELETED_PREFIX = "tenant:account_deleted:";

/** Stable Redis key for one tenant user's account-deletion flag. */
export function accountDeletedCacheKey(tenant: string, userId: string): string {
  return `${ACCOUNT_DELETED_PREFIX}${tenant.trim().toLowerCase()}:${userId}`;
}

/** Cached flag: `true`/`false` when present, `null` when unknown (probe the DB). */
export async function readAccountDeletedState(
  tenant: string,
  userId: string,
): Promise<boolean | null> {
  const value = await redisGetStrict(accountDeletedCacheKey(tenant, userId));
  if (value === "1") return true;
  if (value === "0") return false;
  return null;
}

/** Records the authoritative result of the DB probe. */
export async function cacheAccountDeletedState(
  tenant: string,
  userId: string,
  deleted: boolean,
): Promise<void> {
  await redisSet(
    accountDeletedCacheKey(tenant, userId),
    deleted ? "1" : "0",
    ACCOUNT_DELETED_CACHE_TTL_SECONDS,
  );
}

/**
 * Clears the flag for the given users after a faculty soft-delete/restore.
 * Best-effort: auth already fails closed when Redis is unavailable.
 */
export async function clearAccountDeletedState(
  tenant: string,
  userIds: ReadonlyArray<string | null | undefined>,
): Promise<void> {
  const unique = [
    ...new Set(userIds.filter((id): id is string => typeof id === "string" && id.length > 0)),
  ];
  if (unique.length === 0) return;
  await Promise.all(unique.map((userId) => redisDel(accountDeletedCacheKey(tenant, userId))));
}
