import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  withTenant: vi.fn(),
  withTenantRead: vi.fn(),
}));

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),
  withTenant: (...args: unknown[]) => h.withTenant(...args),
  withTenantRead: (...args: unknown[]) => h.withTenantRead(...args),
}));

import { findOverlappingSessions } from "../repository/db/sessionRepositoryQueries.js";

const LIVE_ROW = {
  id: "s-live",
  name: "Hifz 2026",
  startDate: "2026-01-01",
  endDate: "2026-06-30",
  status: "open",
};

/** Fake drizzle chain: `select(projection).from(table).where(conditions)`. */
function fakeTransaction(rows: unknown[]) {
  const where = vi.fn().mockResolvedValue(rows);
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  return { select, from, where };
}

describe("findOverlappingSessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads the primary so the friendly 409 and sessions_no_overlap_excl see the same rows", async () => {
    // The exclusion constraint lives on the primary. A replica probe can reject against a
    // just-archived session (false 409) or miss a just-written peer (generic constraint
    // 409 after the guard said "no conflict"), so the guard must not read a lagging pool.
    const tx = fakeTransaction([LIVE_ROW]);
    h.withTenant.mockImplementation(async (_tenant: string, callback: (tx: unknown) => unknown) =>
      callback(tx),
    );

    const conflicts = await findOverlappingSessions("Demo", {
      startDate: "2026-03-01",
      endDate: "2026-08-31",
    });

    expect(h.withTenant).toHaveBeenCalledWith("demo", expect.any(Function));
    expect(h.withTenantRead).not.toHaveBeenCalled();
    expect(conflicts).toEqual([LIVE_ROW]);
    expect(tx.where).toHaveBeenCalledTimes(1);
  });

  it("returns no conflicts without touching a reader when the range is dateless", async () => {
    // A dateless session has a NULL period, so the database constraint cannot see it either.
    await expect(
      findOverlappingSessions("Demo", { startDate: "", endDate: null }),
    ).resolves.toEqual([]);
    expect(h.withTenant).not.toHaveBeenCalled();
    expect(h.withTenantRead).not.toHaveBeenCalled();
  });
});
