import { describe, expect, it } from "vitest";
import {
  ACCOUNT_DELETED_CACHE_TTL_SECONDS,
  accountDeletedCacheKey,
  cacheAccountDeletedState,
  clearAccountDeletedState,
  readAccountDeletedState,
} from "./accountDeletionCache.js";

const TENANT = "cache-test-ws";
const USER = "cache-test-user";

describe("accountDeletionCache", () => {
  it("normalizes the tenant into a stable key", () => {
    expect(accountDeletedCacheKey("  ACME ", "u-1")).toBe("tenant:account_deleted:acme:u-1");
  });

  it("round-trips true and false, then clears back to unknown", async () => {
    expect(await readAccountDeletedState(TENANT, USER)).toBeNull();

    await cacheAccountDeletedState(TENANT, USER, false);
    expect(await readAccountDeletedState(TENANT, USER)).toBe(false);

    await cacheAccountDeletedState(TENANT, USER, true);
    expect(await readAccountDeletedState(TENANT, USER)).toBe(true);

    await clearAccountDeletedState(TENANT, [USER]);
    expect(await readAccountDeletedState(TENANT, USER)).toBeNull();
  });

  it("dedupes and ignores empty ids when clearing", async () => {
    await Promise.all([
      cacheAccountDeletedState(TENANT, "u-a", true),
      cacheAccountDeletedState(TENANT, "u-b", true),
    ]);
    await clearAccountDeletedState(TENANT, ["u-a", "u-a", "", null, undefined]);
    expect(await readAccountDeletedState(TENANT, "u-a")).toBeNull();
    expect(await readAccountDeletedState(TENANT, "u-b")).toBe(true);
    await clearAccountDeletedState(TENANT, ["u-b"]);
  });

  it("bounds a cached negative by a short TTL constant", () => {
    expect(ACCOUNT_DELETED_CACHE_TTL_SECONDS).toBeGreaterThan(0);
    expect(ACCOUNT_DELETED_CACHE_TTL_SECONDS).toBeLessThanOrEqual(60);
  });
});
