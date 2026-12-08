import { beforeEach, describe, expect, it, vi } from "vitest";
import { runWithTenant } from "@mms/be-core/http";
import {
  upsertWorkspaceUsersHelper,
  updateWorkspaceUserHelper,
  deleteUserByIdHelper,
} from "../tenant/use-cases/userMutationUseCases.js";
import { createUsersUseCases } from "../tenant/use-cases/usersUseCases.js";

const mocks = vi.hoisted(() => ({
  getHydratedUsers: vi.fn(),
  saveUsers: vi.fn(),
  getRawUsers: vi.fn(),
  invalidateTenantRbac: vi.fn(),
  broadcastCollection: vi.fn(),
  isFacultyDesignationRoleLocked: vi.fn(),
  deleteRefreshTokensForUser: vi.fn(),
  revokeAllUserSessions: vi.fn(),
  revokeUserSessionKeys: vi.fn(),
}));

vi.mock("../tenant/deps.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../tenant/deps.js")>()),
  getHydratedUsers: mocks.getHydratedUsers,
  saveUsers: mocks.saveUsers,
  getRawUsers: mocks.getRawUsers,
  deleteRefreshTokensForUser: mocks.deleteRefreshTokensForUser,
}));

vi.mock("@mms/be-core/auth/sessionRevocation", () => ({
  revokeAllUserSessions: mocks.revokeAllUserSessions,
  revokeUserSessionKeys: mocks.revokeUserSessionKeys,
}));

vi.mock("@mms/be-core/rbac", () => ({
  invalidateTenantRbac: mocks.invalidateTenantRbac,
}));

vi.mock("@mms/be-core/realtime", () => ({
  broadcastCollection: mocks.broadcastCollection,
}));

vi.mock("../faculty/use-cases/facultyUserRoleGuards.js", () => ({
  isFacultyDesignationRoleLocked: mocks.isFacultyDesignationRoleLocked,
}));

vi.mock("../tenant/use-cases/userActivityLogUseCases.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../tenant/use-cases/userActivityLogUseCases.js")>()),
  recordUserActivityLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../tenant/services/userConfigService.js", () => ({
  loadUserFieldConfig: vi.fn(async () => ({
    customFields: [{ id: "department" }, { id: "empty" }],
  })),
  saveUserFieldConfig: vi.fn(),
}));

describe("userMutationUseCases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("upsertWorkspaceUsersHelper", () => {
    it("strips credential and lifecycle fields before saving bulk records", async () => {
      mocks.getHydratedUsers.mockResolvedValue([
        {
          id: "u-1",
          name: "Old Target",
          email: "target@demo.local",
          role: "teacher",
          status: "active",
          twoFactorEnabled: false,
        },
      ]);
      mocks.saveUsers.mockResolvedValue(undefined);

      await runWithTenant("demo", () =>
        upsertWorkspaceUsersHelper(
          [
            {
              id: "u-1",
              name: "Target",
              email: "target@demo.local",
              role: "teacher",
              status: "active",
              twoFactorEnabled: false,
              temporaryPassword: "Hacked123!",
              passwordHash: "injected-hash",
              deletedAt: "2026-01-01T00:00:00Z",
              deletedBy: "u-evil",
              workspaceSubdomain: "other",
              profileJson: { evil: true },
            } as never,
          ],
          "admin",
        ),
      );

      expect(mocks.saveUsers).toHaveBeenCalledTimes(1);
      const saved = mocks.saveUsers.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({
        id: "u-1",
        name: "Target",
        email: "target@demo.local",
        role: "teacher",
        status: "active",
        twoFactorEnabled: false,
      });
      expect(saved[0]).not.toHaveProperty("temporaryPassword");
      expect(saved[0]).not.toHaveProperty("passwordHash");
      expect(saved[0]).not.toHaveProperty("deletedAt");
      expect(saved[0]).not.toHaveProperty("deletedBy");
      expect(saved[0]).not.toHaveProperty("workspaceSubdomain");
      expect(saved[0]).not.toHaveProperty("profileJson");
    });

    it("preserves stored status and twoFactorEnabled when omitted from PUT /api/users/bulk (BE-C04)", async () => {
      mocks.getHydratedUsers.mockResolvedValue([
        {
          id: "u-1",
          name: "Suspended User",
          email: "susp@demo.local",
          role: "teacher",
          status: "suspended",
          twoFactorEnabled: true,
        },
      ]);
      mocks.saveUsers.mockResolvedValue(undefined);

      await runWithTenant("demo", () =>
        upsertWorkspaceUsersHelper(
          [
            {
              id: "u-1",
              name: "Suspended User Updated",
              email: "susp@demo.local",
              role: "teacher",
            } as never,
          ],
          "admin",
        ),
      );

      const saved = mocks.saveUsers.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
      expect(saved[0]?.status).toBe("suspended");
      expect(saved[0]?.twoFactorEnabled).toBe(true);
    });

    it("rejects unknown user ids in PUT /api/users/bulk (BE-H01)", async () => {
      mocks.getHydratedUsers.mockResolvedValue([]);

      await expect(
        runWithTenant("demo", () =>
          upsertWorkspaceUsersHelper(
            [
              {
                id: "u-unknown",
                name: "Ghost",
                email: "ghost@demo.local",
                role: "teacher",
              } as never,
            ],
            "admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("updateWorkspaceUserHelper self-protection", () => {
    const repo = { findTenantUserRowById: vi.fn() };

    it("rejects changing your own role", async () => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-self",
        workspaceSubdomain: "demo",
        role: "admin",
        status: "active",
        deletedAt: null,
      });

      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-self",
            { role: "teacher" },
            "u-self",
            "admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 400, type: "self_role_change" });
    });

    it("rejects moving your own account off active", async () => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-self",
        workspaceSubdomain: "demo",
        role: "admin",
        status: "active",
        deletedAt: null,
      });

      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-self",
            { status: "suspended" },
            "u-self",
            "admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 400, type: "self_status_change" });
    });
  });

  describe("deleteUserByIdHelper self-protection", () => {
    it("refuses to delete your own account before touching the row", async () => {
      const repo = { findTenantUserRowById: vi.fn() };

      await expect(
        runWithTenant("demo", () =>
          deleteUserByIdHelper(repo as never, "u-self", "u-self", "admin"),
        ),
      ).rejects.toMatchObject({ statusCode: 400, type: "self_delete" });

      expect(repo.findTenantUserRowById).not.toHaveBeenCalled();
    });

    it("requires an actor role", async () => {
      const repo = { findTenantUserRowById: vi.fn() };

      await expect(
        runWithTenant("demo", () =>
          deleteUserByIdHelper(repo as never, "u-1", "u-admin", undefined),
        ),
      ).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe("last-active-admin guard", () => {
    const repo = { findTenantUserRowById: vi.fn() };

    it("rejects deleting the last active administrator", async () => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-admin",
        workspaceSubdomain: "demo",
        role: "admin",
        status: "active",
        deletedAt: null,
        name: "Admin",
      });
      mocks.getRawUsers.mockResolvedValue([{ id: "u-admin", role: "admin", status: "active" }]);

      await expect(
        runWithTenant("demo", () =>
          deleteUserByIdHelper(repo as never, "u-admin", "u-other", "admin"),
        ),
      ).rejects.toMatchObject({ statusCode: 403, type: "last_admin_delete" });
    });

    it("rejects demoting the last active administrator", async () => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-admin",
        workspaceSubdomain: "demo",
        role: "admin",
        status: "active",
        deletedAt: null,
      });
      mocks.getRawUsers.mockResolvedValue([{ id: "u-admin", role: "admin", status: "active" }]);

      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-admin",
            { role: "teacher" },
            "u-other",
            "admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 403, type: "last_admin_mutation" });
    });

    it("rejects deactivating the last active administrator", async () => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-admin",
        workspaceSubdomain: "demo",
        role: "admin",
        status: "active",
        deletedAt: null,
      });
      mocks.getRawUsers.mockResolvedValue([{ id: "u-admin", role: "admin", status: "active" }]);

      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-admin",
            { status: "suspended" },
            "u-other",
            "admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 403, type: "last_admin_mutation" });
    });
  });

  describe("platform-managed super admin role", () => {
    const repo = {
      findTenantUserRowById: vi.fn(),
      bulkSaveActivityLogs: vi.fn().mockResolvedValue(undefined),
    };

    it("rejects promoting a user to the platform-managed role", async () => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-teacher",
        workspaceSubdomain: "demo",
        role: "teacher",
        status: "active",
        deletedAt: null,
      });

      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-teacher",
            { role: "super_admin" },
            "u-owner",
            "super_admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 403, type: "platform_managed_role" });
    });

    it("rejects demoting the apex super admin from the tenant users module", async () => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-owner",
        workspaceSubdomain: "demo",
        role: "super_admin",
        status: "active",
        deletedAt: null,
      });

      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-owner",
            { role: "admin" },
            "u-other-owner",
            "super_admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 403, type: "platform_managed_role" });
    });

    it("allows editing other fields of the apex account without changing its role", async () => {
      const editRepo = {
        findTenantUserRowById: vi.fn().mockResolvedValue({
          id: "u-owner",
          workspaceSubdomain: "demo",
          role: "super_admin",
          status: "active",
          deletedAt: null,
        }),
        updateTenantUserRowById: vi.fn().mockResolvedValue({
          status: "updated",
          row: {
            id: "u-owner",
            workspaceSubdomain: "demo",
            role: "super_admin",
            status: "active",
            twoFactorEnabled: true,
            name: "Owner",
          },
        }),
        bulkSaveActivityLogs: vi.fn().mockResolvedValue(undefined),
      };

      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            editRepo as never,
            "u-owner",
            { twoFactorEnabled: true },
            "u-owner",
            "super_admin",
          ),
        ),
      ).resolves.toBeDefined();
    });

    it("rejects creating or promoting a super admin through the bulk upsert", async () => {
      mocks.getHydratedUsers.mockResolvedValue([
        { id: "u-teacher", role: "teacher", status: "active" },
      ]);

      await expect(
        runWithTenant("demo", () =>
          upsertWorkspaceUsersHelper(
            [
              {
                id: "u-teacher",
                name: "Teacher",
                email: "teacher@demo.local",
                role: "super_admin",
                status: "active",
                twoFactorEnabled: false,
              },
            ] as never,
            "super_admin",
            undefined,
            "u-owner",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 403, type: "platform_managed_role" });
    });

    it("rejects mutating the apex super admin row through the bulk upsert", async () => {
      mocks.getHydratedUsers.mockResolvedValue([
        { id: "u-owner", role: "super_admin", status: "active" },
      ]);

      await expect(
        runWithTenant("demo", () =>
          upsertWorkspaceUsersHelper(
            [
              {
                id: "u-owner",
                name: "Owner",
                email: "owner@demo.local",
                role: "admin",
                status: "active",
                twoFactorEnabled: false,
              },
            ] as never,
            "super_admin",
            undefined,
            "u-owner",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 403, type: "platform_managed_role" });
    });
  });

  describe("session revocation on suspend, deactivate, or role change (BE-C03)", () => {
    it("revokes sessions and refresh tokens when status becomes suspended or inactive, or role changes", async () => {
      const repo = {
        findTenantUserRowById: vi.fn().mockResolvedValue({
          id: "u-target",
          workspaceSubdomain: "demo",
          role: "teacher",
          status: "active",
          deletedAt: null,
          name: "Target",
        }),
        updateTenantUserRowById: vi.fn().mockResolvedValue({ status: "updated" }),
        bulkSaveActivityLogs: vi.fn().mockResolvedValue(undefined),
      };
      mocks.deleteRefreshTokensForUser.mockResolvedValue(undefined);
      mocks.revokeAllUserSessions.mockResolvedValue(undefined);
      mocks.revokeUserSessionKeys.mockResolvedValue(undefined);

      await runWithTenant("demo", () =>
        updateWorkspaceUserHelper(
          repo as never,
          "u-target",
          { status: "inactive" },
          "u-admin",
          "admin",
        ),
      );

      expect(mocks.revokeAllUserSessions).toHaveBeenCalledWith("u-target");
      expect(mocks.revokeUserSessionKeys).toHaveBeenCalledWith("u-target");
      expect(mocks.deleteRefreshTokensForUser).toHaveBeenCalledWith("u-target");

      vi.clearAllMocks();
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-target",
        workspaceSubdomain: "demo",
        role: "teacher",
        status: "active",
        deletedAt: null,
        name: "Target",
      });
      repo.updateTenantUserRowById.mockResolvedValue({ status: "updated" });

      await runWithTenant("demo", () =>
        updateWorkspaceUserHelper(
          repo as never,
          "u-target",
          { role: "librarian" },
          "u-admin",
          "admin",
        ),
      );

      expect(mocks.revokeAllUserSessions).toHaveBeenCalledWith("u-target");
      expect(mocks.revokeUserSessionKeys).toHaveBeenCalledWith("u-target");
      expect(mocks.deleteRefreshTokensForUser).toHaveBeenCalledWith("u-target");
    });
  });

  describe("temporary role grants (update)", () => {
    const repo = { findTenantUserRowById: vi.fn(), updateTenantUserRowById: vi.fn() };

    beforeEach(() => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-target",
        workspaceSubdomain: "demo",
        role: "teacher",
        status: "active",
        deletedAt: null,
        name: "Target",
        contactId: null,
      });
      repo.updateTenantUserRowById.mockResolvedValue({ status: "updated" });
    });

    it("persists the expiry together with the role to fall back to", async () => {
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

      await runWithTenant("demo", () =>
        updateWorkspaceUserHelper(
          repo as never,
          "u-target",
          { role: "registrar", temporaryRole: true, roleExpiry: tomorrow },
          "u-admin",
          "admin",
        ),
      );

      const patch = repo.updateTenantUserRowById.mock.calls[0]?.[2] as {
        role?: string;
        profilePatch?: Record<string, unknown>;
      };
      expect(patch.role).toBe("registrar");
      expect(patch.profilePatch).toMatchObject({
        temporaryRole: true,
        roleExpiry: `${tomorrow}T23:59:59.999Z`,
        rolePriorRole: "teacher",
      });
    });

    it("rejects a temporary grant that does not change the role", async () => {
      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-target",
            { role: "teacher", temporaryRole: true, roleExpiry: "2999-01-01" },
            "u-admin",
            "admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 400, type: "temporary_role_requires_change" });
      expect(repo.updateTenantUserRowById).not.toHaveBeenCalled();
    });

    it("clears the markers when a role changes permanently", async () => {
      await runWithTenant("demo", () =>
        updateWorkspaceUserHelper(
          repo as never,
          "u-target",
          { role: "librarian" },
          "u-admin",
          "admin",
        ),
      );

      const patch = repo.updateTenantUserRowById.mock.calls[0]?.[2] as {
        profilePatch?: Record<string, unknown>;
      };
      expect(patch.profilePatch).toMatchObject({
        temporaryRole: null,
        roleExpiry: null,
        rolePriorRole: null,
      });
    });
  });

  describe("Setup custom fields (profile_json patch)", () => {
    const repo = {
      findTenantUserRowById: vi.fn(),
      updateTenantUserRowById: vi.fn(),
    };

    beforeEach(() => {
      repo.findTenantUserRowById.mockResolvedValue({
        id: "u-target",
        workspaceSubdomain: "demo",
        role: "teacher",
        status: "active",
        deletedAt: null,
        name: "Target",
        contactId: null,
      });
      repo.updateTenantUserRowById.mockResolvedValue({ status: "updated" });
    });

    it("writes validated custom-field values into the profile patch", async () => {
      await runWithTenant("demo", () =>
        updateWorkspaceUserHelper(
          repo as never,
          "u-target",
          { customFields: { department: "Sciences", empty: null } },
          "u-admin",
          "admin",
        ),
      );

      const patch = repo.updateTenantUserRowById.mock.calls[0]?.[2] as {
        profilePatch?: Record<string, unknown>;
      };
      // `null` travels through so the repository can delete the stored key.
      expect(patch.profilePatch).toEqual({ department: "Sciences", empty: null });
    });

    it("rejects an unknown custom field instead of persisting it", async () => {
      await expect(
        runWithTenant("demo", () =>
          updateWorkspaceUserHelper(
            repo as never,
            "u-target",
            { customFields: { notConfigured: "x" } },
            "u-admin",
            "admin",
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 400, type: "unknown_custom_field" });

      expect(repo.updateTenantUserRowById).not.toHaveBeenCalled();
    });
  });
});

describe("bulk user deletion result reporting", () => {
  it("counts a failed item instead of hiding it behind a successful batch", async () => {
    const repo = {
      findTenantUserRowById: vi.fn(async (_tenant: string, id: string) => ({
        id,
        role: "teacher",
        status: "active",
        deletedAt: null,
        name: id,
      })),
      softDeleteTenantUserRow: vi.fn(async (_tenant: string, id: string) => id === "u-1"),
    };
    const useCases = createUsersUseCases(repo as never);

    const result = await runWithTenant("demo", () =>
      useCases.bulkSoftDeleteUsers(["u-1", "u-2"], "u-admin", "admin"),
    );

    expect(result).toEqual({ succeeded: 1, failed: 1 });
  });

  it("counts a thrown per-item failure as failed rather than rejecting the batch", async () => {
    const repo = {
      findTenantUserRowById: vi.fn(async (_tenant: string, id: string) => ({
        id,
        role: "teacher",
        status: "active",
        deletedAt: null,
        name: id,
      })),
      softDeleteTenantUserRow: vi.fn().mockRejectedValue(new Error("db exploded")),
    };
    const useCases = createUsersUseCases(repo as never);

    const result = await runWithTenant("demo", () =>
      useCases.bulkSoftDeleteUsers(["u-1"], "u-admin", "admin"),
    );

    expect(result).toEqual({ succeeded: 0, failed: 1 });
  });
});
