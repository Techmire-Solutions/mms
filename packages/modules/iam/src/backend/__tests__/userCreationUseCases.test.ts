import { beforeEach, describe, expect, it, vi } from "vitest";
import { runWithTenant } from "@mms/be-core/http";
import { verifyPassword } from "../tenant/deps.js";
import { createWorkspaceUserHelper } from "../tenant/use-cases/userCreationUseCases.js";

const mocks = vi.hoisted(() => ({
  getHydratedUsers: vi.fn(),
  saveUsers: vi.fn(),
  getRawUsers: vi.fn(),
  invalidateTenantRbac: vi.fn(),
  broadcastCollection: vi.fn(),
  assertPasswordMeetsPolicy: vi.fn(),
  sendTenantWelcomeEmail: vi.fn(),
  loadContactsByIds: vi.fn(),
}));

vi.mock("../tenant/deps.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../tenant/deps.js")>()),
  getHydratedUsers: mocks.getHydratedUsers,
  saveUsers: mocks.saveUsers,
  getRawUsers: mocks.getRawUsers,
  assertPasswordMeetsPolicy: mocks.assertPasswordMeetsPolicy,
  sendTenantWelcomeEmail: mocks.sendTenantWelcomeEmail,
  loadContactsByIds: mocks.loadContactsByIds,
}));

vi.mock("@mms/be-core/rbac", () => ({
  invalidateTenantRbac: mocks.invalidateTenantRbac,
}));

vi.mock("@mms/be-core/realtime", () => ({
  broadcastCollection: mocks.broadcastCollection,
}));

vi.mock("../tenant/use-cases/userActivityLogUseCases.js", () => ({
  recordUserActivityLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../tenant/services/userConfigService.js", () => ({
  loadUserFieldConfig: vi.fn(async () => ({ customFields: [{ id: "department" }] })),
  saveUserFieldConfig: vi.fn(),
}));

const repo = {
  bulkSaveActivityLogs: vi.fn().mockResolvedValue(undefined),
  findTenantUserByLoginEmail: vi.fn().mockResolvedValue(null),
  insertTenantUserRow: vi.fn().mockResolvedValue(undefined),
} as never;

const baseInput = {
  contactId: "",
  name: "New Teacher",
  email: "teacher@demo.local",
  role: "teacher",
  status: "active" as const,
  twoFactorEnabled: false,
};

function savedRecord(): Record<string, unknown> {
  const insertMock = (repo as { insertTenantUserRow: ReturnType<typeof vi.fn> })
    .insertTenantUserRow;
  return insertMock.mock.calls[0]?.[1] as Record<string, unknown>;
}

describe("createWorkspaceUserHelper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getHydratedUsers.mockResolvedValue([]);
    mocks.getRawUsers.mockResolvedValue([]);
    mocks.saveUsers.mockResolvedValue(undefined);
    mocks.assertPasswordMeetsPolicy.mockResolvedValue(undefined);
    mocks.sendTenantWelcomeEmail.mockResolvedValue({ sent: true });
  });

  it("verifies admin-set-password accounts and stores a hash that matches the temporary password", async () => {
    const temporaryPassword = "TempPass123!";

    await runWithTenant("demo", () =>
      createWorkspaceUserHelper(
        repo,
        { ...baseInput, setupMethod: "password", password: temporaryPassword },
        "actor",
        "admin",
      ),
    );

    const record = savedRecord();
    expect(record.mustChangePassword).toBe(true);
    expect(String(record.emailVerifiedAt)).toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(record.passwordHash).toEqual(expect.any(String));
    // The production login path validates this exact hash.
    await expect(verifyPassword(temporaryPassword, String(record.passwordHash))).resolves.toBe(
      true,
    );
    await expect(verifyPassword("WrongPassword!", String(record.passwordHash))).resolves.toBe(
      false,
    );
    expect(mocks.sendTenantWelcomeEmail).not.toHaveBeenCalled();
  });

  it("honours forceReset=false for password mode", async () => {
    await runWithTenant("demo", () =>
      createWorkspaceUserHelper(
        repo,
        { ...baseInput, setupMethod: "password", password: "TempPass123!", forceReset: false },
        "actor",
        "admin",
      ),
    );

    expect(savedRecord().mustChangePassword).toBe(false);
  });

  it("keeps invite-created accounts unverified until activation", async () => {
    await runWithTenant("demo", () =>
      createWorkspaceUserHelper(repo, { ...baseInput, setupMethod: "invite" }, "actor", "admin"),
    );

    const record = savedRecord();
    expect(record.emailVerifiedAt).toBeUndefined();
    expect(mocks.sendTenantWelcomeEmail).toHaveBeenCalledTimes(1);
  });

  it("rejects password mode without a password", async () => {
    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, setupMethod: "password" },
          "actor",
          "admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: "validation_error" });
    expect(mocks.saveUsers).not.toHaveBeenCalled();
  });

  it("rejects a missing setup method (no silent unloggable account)", async () => {
    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(repo, { ...baseInput } as never, "actor", "admin"),
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: "validation_error" });
    expect(mocks.saveUsers).not.toHaveBeenCalled();
  });

  it("rejects creating a platform-managed super admin", async () => {
    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, role: "super_admin", setupMethod: "invite" },
          "actor",
          "super_admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 403, type: "platform_managed_role" });
    expect(mocks.saveUsers).not.toHaveBeenCalled();
  });

  it("allows workspace Super User variants (SUPER_USER / owner) to create an Admin and normalizes role to admin", async () => {
    await runWithTenant("demo", () =>
      createWorkspaceUserHelper(
        repo,
        {
          ...baseInput,
          email: "newadmin@demo.local",
          role: "ADMIN",
          workspaceSubdomain: "demo",
          setupMethod: "password",
          password: "AdminTemp123!",
        },
        "actor-su",
        "SUPER_USER",
      ),
    );

    const record = savedRecord();
    expect(record.role).toBe("admin");
    expect(record.workspaceSubdomain).toBe("demo");
  });

  it("rejects cross-workspace user creation when payload workspaceSubdomain mismatches active tenant", async () => {
    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          {
            ...baseInput,
            email: "newadmin@other.local",
            role: "admin",
            workspaceSubdomain: "other",
            setupMethod: "invite",
          },
          "actor-su",
          "super_user",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 403, type: "cross_workspace_forbidden" });
    expect(mocks.saveUsers).not.toHaveBeenCalled();
  });

  it("ignores client-supplied id so an admin cannot overwrite super_admin on create (BE-C01)", async () => {
    const insertMock = (repo as { insertTenantUserRow: ReturnType<typeof vi.fn> })
      .insertTenantUserRow;
    insertMock.mockClear();

    const res = await runWithTenant("demo", () =>
      createWorkspaceUserHelper(
        repo,
        {
          ...baseInput,
          id: "u-super-admin",
          email: "attacker@demo.local",
          role: "teacher",
          setupMethod: "password",
          password: "TempPass123!",
        } as never,
        "actor-admin",
        "admin",
      ),
    );

    expect(res.user.id).not.toBe("u-super-admin");
    expect(insertMock).toHaveBeenCalledTimes(1);
    const insertedRow = insertMock.mock.calls[0]?.[1] as { id: string };
    expect(insertedRow.id).not.toBe("u-super-admin");
  });

  it("rejects missing or soft-deleted contactId on create (BE-H07)", async () => {
    mocks.loadContactsByIds.mockResolvedValue([]);

    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, contactId: "c-missing", setupMethod: "invite" },
          "actor",
          "admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: "validation_error" });

    mocks.loadContactsByIds.mockResolvedValue([
      { id: "c-deleted", name: "Deleted Contact", deletedAt: "2026-01-01T00:00:00Z" },
    ]);

    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, contactId: "c-deleted", setupMethod: "invite" },
          "actor",
          "admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: "validation_error" });
  });

  it("fails closed when actorRole is omitted (BE-H08)", async () => {
    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, setupMethod: "invite" },
          "actor",
          undefined,
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("persists Setup custom-field values on the created row", async () => {
    const insertMock = (repo as { insertTenantUserRow: ReturnType<typeof vi.fn> })
      .insertTenantUserRow;
    insertMock.mockClear();

    await runWithTenant("demo", () =>
      createWorkspaceUserHelper(
        repo,
        { ...baseInput, setupMethod: "invite", customFields: { department: "Sciences" } },
        "actor",
        "admin",
      ),
    );

    const insertedRow = insertMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(insertedRow.department).toBe("Sciences");
    // Server-owned fields are untouched by the custom-field map.
    expect(insertedRow.role).toBe("teacher");
    expect(insertedRow.workspaceSubdomain).toBe("demo");
  });

  it("persists the temporary-role markers so the expiry sweep can withdraw the role", async () => {
    const insertMock = (repo as { insertTenantUserRow: ReturnType<typeof vi.fn> })
      .insertTenantUserRow;
    insertMock.mockClear();

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    await runWithTenant("demo", () =>
      createWorkspaceUserHelper(
        repo,
        { ...baseInput, setupMethod: "invite", temporaryRole: true, roleExpiry: tomorrow },
        "actor",
        "admin",
      ),
    );

    const insertedRow = insertMock.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(insertedRow.temporaryRole).toBe(true);
    expect(insertedRow.roleExpiry).toBe(`${tomorrow}T23:59:59.999Z`);
    expect(insertedRow.role).toBe("teacher");
  });

  it("rejects a temporary role without a usable expiry before inserting", async () => {
    const insertMock = (repo as { insertTenantUserRow: ReturnType<typeof vi.fn> })
      .insertTenantUserRow;
    insertMock.mockClear();

    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, setupMethod: "invite", temporaryRole: true },
          "actor",
          "admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: "role_expiry_required" });

    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, setupMethod: "invite", temporaryRole: true, roleExpiry: "2000-01-01" },
          "actor",
          "admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: "role_expiry_past" });

    expect(insertMock).not.toHaveBeenCalled();
  });

  it("rejects a custom-field id that is not in the tenant registry before inserting", async () => {
    const insertMock = (repo as { insertTenantUserRow: ReturnType<typeof vi.fn> })
      .insertTenantUserRow;
    insertMock.mockClear();

    await expect(
      runWithTenant("demo", () =>
        createWorkspaceUserHelper(
          repo,
          { ...baseInput, setupMethod: "invite", customFields: { notConfigured: "x" } },
          "actor",
          "admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: "unknown_custom_field" });

    expect(insertMock).not.toHaveBeenCalled();
  });
});
