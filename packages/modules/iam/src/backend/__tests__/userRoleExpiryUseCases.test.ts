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

function repoWith(rows: unknown[]) {
  return {
    listTenantUsersDueRoleExpiry: vi.fn().mockResolvedValue(rows),
    updateTenantUserRowById: vi.fn().mockResolvedValue({ status: "updated" }),
  };
}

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
    expect(repo.updateTenantUserRowById).toHaveBeenCalledWith(
      "demo",
      "u-1",
      expect.objectContaining({
        role: "teacher",
        profilePatch: expect.objectContaining({ status: "active", temporaryRole: null }),
      }),
    );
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
    expect(repo.updateTenantUserRowById).toHaveBeenCalledWith(
      "demo",
      "u-2",
      expect.objectContaining({
        profilePatch: expect.objectContaining({ status: "suspended", roleExpiry: null }),
      }),
    );
    // A suspended account must not keep an elevation path in its patch.
    const patch = repo.updateTenantUserRowById.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(patch.role).toBeUndefined();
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

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 1, suspended: 1, reverted: 0 });
    const patch = repo.updateTenantUserRowById.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(patch.role).toBeUndefined();
  });

  it("skips an account whose row could not be updated", async () => {
    const repo = repoWith([
      { id: "u-4", role: "teacher", roleExpiry: "2026-12-09T23:59:59.999Z", rolePriorRole: null },
    ]);
    repo.updateTenantUserRowById.mockResolvedValue({ status: "not_found" });

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 0, suspended: 0, reverted: 0 });
    expect(mocks.revokeAllUserSessions).not.toHaveBeenCalled();
    expect(mocks.invalidateTenantRbac).not.toHaveBeenCalled();
    expect(mocks.broadcastTenantUpdate).not.toHaveBeenCalled();
  });

  it("does nothing when no expiry is due", async () => {
    const repo = repoWith([]);

    const result = await expireTemporaryRolesForTenant(repo as never, "demo", { now: NOW });

    expect(result).toEqual({ expired: 0, suspended: 0, reverted: 0 });
    expect(repo.updateTenantUserRowById).not.toHaveBeenCalled();
    expect(mocks.invalidateTenantRbac).not.toHaveBeenCalled();
  });

  it("fails closed without a tenant", async () => {
    const repo = repoWith([]);
    await expect(expireTemporaryRolesForTenant(repo as never, "  ")).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
