import { beforeEach, describe, expect, it, vi } from "vitest";
import { expireTemporaryRolesForTenant } from "../tenant/use-cases/userRoleExpiryUseCases.js";

const mocks = vi.hoisted(() => ({
  revokeAllUserSessions: vi.fn(),
  revokeUserSessionKeys: vi.fn(),
  deleteRefreshTokensForUser: vi.fn(),
  invalidateTenantRbac: vi.fn(),
  broadcastTenantUpdate: vi.fn(),
  recordUserActivityLog: vi.fn(),
}));

vi.mock("@mms/be-core/auth/sessionRevocation", () => ({
  revokeAllUserSessions: mocks.revokeAllUserSessions,
  revokeUserSessionKeys: mocks.revokeUserSessionKeys,
}));

vi.mock("@mms/be-core/realtime", () => ({
  broadcastTenantUpdate: mocks.broadcastTenantUpdate,
}));

vi.mock("../tenant/deps.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../tenant/deps.js")>()),
  deleteRefreshTokensForUser: mocks.deleteRefreshTokensForUser,
  invalidateTenantRbac: mocks.invalidateTenantRbac,
}));

vi.mock("../tenant/use-cases/userActivityLogUseCases.js", () => ({
  recordUserActivityLog: mocks.recordUserActivityLog,
}));

const NOW = new Date("2026-12-10T00:00:00.000Z");

/**
 * Fake repository. `claim` records the decision the atomic UPDATE would return
 * (`null` simulates a concurrent worker that already claimed the row).
 */
function repoWith(
  rows: unknown[],
  options: {
    claim?: (id: string) => { applied: "reverted" | "suspended" } | null;
    liveRows?: unknown[];
  } = {},
) {
  return {
    listTenantUsersDueRoleExpiry: vi.fn().mockResolvedValue(rows),
    listTenantUsersPage: vi.fn().mockResolvedValue({
      rows: options.liveRows ?? [],
      total: (options.liveRows ?? []).length,
      page: 1,
      limit: 5000,
      hasMore: false,
    }),
    claimExpiredTemporaryRole: vi.fn(async (_tenant: string, id: string, claimOptions: unknown) => {
      if (options.claim) return options.claim(id);
      const priorRole = (claimOptions as { priorRole: string | null }).priorRole;
      return { applied: priorRole ? ("reverted" as const) : ("suspended" as const) };
    }),
  };
}

const ADMIN_ROW = { id: "u-admin", role: "admin", status: "active" };

describe("expireTemporaryRolesForTenant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.recordUserActivityLog.mockResolvedValue(undefined);
    mocks.invalidateTenantRbac.mockResolvedValue(undefined);
  });

  it("reverts to the recorded prior role and revokes every live session", async () => {
    const repo = repoWith([
      {
        id: "u-1",
        role: "registrar",
        roleExpiry: "2026-12-09T23:59:59.999Z",
        rolePriorRole: "teacher",
      },
    ]);

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 1, suspended: 0, reverted: 1 });
    expect(repo.claimExpiredTemporaryRole).toHaveBeenCalledWith("demo", "u-1", {
      now: NOW,
      priorRole: "teacher",
    });
    expect(mocks.revokeAllUserSessions).toHaveBeenCalledWith("u-1");
    expect(mocks.revokeUserSessionKeys).toHaveBeenCalledWith("u-1");
    expect(mocks.deleteRefreshTokensForUser).toHaveBeenCalledWith("u-1");
    expect(mocks.invalidateTenantRbac).toHaveBeenCalledWith("demo");
    expect(mocks.broadcastTenantUpdate).toHaveBeenCalledWith("demo", "collection", "users");
    expect(mocks.recordUserActivityLog).toHaveBeenCalledWith(
      expect.anything(),
      "demo",
      "system",
      "update",
      expect.stringContaining("restored role teacher"),
      "system",
      expect.objectContaining({ targetUserId: "u-1" }),
    );
  });

  it("suspends an account created with a temporary role (no prior role)", async () => {
    const repo = repoWith([
      {
        id: "u-2",
        role: "librarian",
        roleExpiry: "2026-12-09T23:59:59.999Z",
        rolePriorRole: null,
      },
    ]);

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 1, suspended: 1, reverted: 0 });
    expect(repo.claimExpiredTemporaryRole).toHaveBeenCalledWith("demo", "u-2", {
      now: NOW,
      priorRole: null,
    });
  });

  it("never restores a platform-managed prior role", async () => {
    const repo = repoWith([
      {
        id: "u-3",
        role: "admin",
        roleExpiry: "2026-12-09T23:59:59.999Z",
        rolePriorRole: "super_admin",
      },
    ]);
    // Two live admins, so the retained-admin rule does not fire.
    const repoWithAdmins = repoWith(
      [
        {
          id: "u-3",
          role: "admin",
          roleExpiry: "2021-01-01T00:00:00.000Z",
          rolePriorRole: "super_admin",
        },
      ],
      { liveRows: [ADMIN_ROW, { id: "u-other", role: "admin", status: "active" }] },
    );

    const result = await expireTemporaryRolesForTenant(repoWithAdmins as never, "demo", {
      now: NOW,
    });

    expect(result).toEqual({ expired: 1, suspended: 1, reverted: 0 });
    expect(repoWithAdmins.claimExpiredTemporaryRole).toHaveBeenCalledWith("demo", "u-3", {
      now: NOW,
      priorRole: null,
    });
    expect(repo.claimExpiredTemporaryRole).not.toHaveBeenCalled();
  });

  it("does not apply an expiry another worker already claimed", async () => {
    const repo = repoWith(
      [{ id: "u-4", role: "teacher", roleExpiry: "2026-12-09T23:59:59.999Z", rolePriorRole: null }],
      { claim: () => null },
    );

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 0, suspended: 0, reverted: 0 });
    expect(mocks.revokeAllUserSessions).not.toHaveBeenCalled();
    expect(mocks.recordUserActivityLog).not.toHaveBeenCalled();
    expect(mocks.invalidateTenantRbac).not.toHaveBeenCalled();
    expect(mocks.broadcastTenantUpdate).not.toHaveBeenCalled();
  });

  it("keeps the workspace's only active admin by expiring into the admin role", async () => {
    const repo = repoWith(
      [
        {
          id: "u-admin",
          role: "super_admin",
          roleExpiry: "2026-12-09T23:59:59.999Z",
          rolePriorRole: null,
        },
      ],
      { liveRows: [ADMIN_ROW], claim: () => ({ applied: "reverted" }) },
    );

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 1, suspended: 0, reverted: 1 });
    expect(repo.claimExpiredTemporaryRole).toHaveBeenCalledWith("demo", "u-admin", {
      now: NOW,
      priorRole: "admin",
    });
  });

  it("suspends an expiring admin when another active admin remains", async () => {
    const repo = repoWith(
      [
        {
          id: "u-admin",
          role: "admin",
          roleExpiry: "2026-12-09T23:59:59.999Z",
          rolePriorRole: null,
        },
      ],
      {
        liveRows: [ADMIN_ROW, { id: "u-second", role: "admin", status: "active" }],
        claim: () => ({ applied: "suspended" }),
      },
    );

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 1, suspended: 1, reverted: 0 });
    expect(repo.claimExpiredTemporaryRole).toHaveBeenCalledWith("demo", "u-admin", {
      now: NOW,
      priorRole: null,
    });
  });

  it("does nothing when no expiry is due", async () => {
    const repo = repoWith([]);

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 0, suspended: 0, reverted: 0 });
    expect(repo.claimExpiredTemporaryRole).not.toHaveBeenCalled();
    expect(repo.listTenantUsersPage).not.toHaveBeenCalled();
  });

  it("fails closed without a tenant", async () => {
    const repo = repoWith([]);
    await expect(expireTemporaryRolesForTenant(repo as never, "  ")).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
