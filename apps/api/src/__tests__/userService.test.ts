import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadContactsByIds } from "@mms/mod-contacts/backend/services";
import type { Contact } from "@mms/contracts";

const mockListTenantUsers = vi.fn();
const mockFindTenantUserById = vi.fn();
const mockFindTenantUserByLoginEmail = vi.fn();
const mockReplaceTenantUsers = vi.fn();
const mockUpsertTenantUserRow = vi.fn();
const mockInsertTenantUserRow = vi.fn();
const mockUpdateTenantUserRowById = vi.fn();
const mockGetCollection = vi.fn();
const mockSaveCollection = vi.fn();
const mockHashPassword = vi.fn();
const mockVerifyPassword = vi.fn();
const mockGetRequestTenant = vi.fn();

vi.mock("@mms/mod-iam/backend/tenant/repository", () => ({
  listTenantUsersByWorkspace: (...args: unknown[]) => mockListTenantUsers(...args),
  findTenantUserRowById: (...args: unknown[]) => mockFindTenantUserById(...args),
  findTenantUserByLoginEmail: (...args: unknown[]) => mockFindTenantUserByLoginEmail(...args),
  replaceTenantUsersForWorkspace: (...args: unknown[]) => mockReplaceTenantUsers(...args),
  upsertTenantUserRow: (...args: unknown[]) => mockUpsertTenantUserRow(...args),
  insertTenantUserRow: (...args: unknown[]) => mockInsertTenantUserRow(...args),
  updateTenantUserRowById: (...args: unknown[]) => mockUpdateTenantUserRowById(...args),
  // The real signature is (workspaceSubdomain, users); the workspace is
  // authoritative and is asserted via the per-row payload's workspaceSubdomain.
  upsertTenantUsersBatch: vi.fn(async (_workspaceSubdomain: string, users: unknown[]) => {
    for (const u of users) {
      await mockUpsertTenantUserRow(u);
    }
  }),
}));

vi.mock("../db/database.js", () => ({
  getCollection: (...args: unknown[]) => mockGetCollection(...args),
  saveCollection: (...args: unknown[]) => mockSaveCollection(...args),
}));

vi.mock("../lib/tenantContext.js", () => ({
  getRequestTenant: () => mockGetRequestTenant(),
}));

vi.mock("../services/auth/passwordService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/auth/passwordService.js")>();
  return {
    ...actual,
    hashPassword: (...args: unknown[]) => mockHashPassword(...args),
    verifyPassword: (...args: unknown[]) => mockVerifyPassword(...args),
  };
});

vi.mock("@mms/mod-contacts/backend/use-cases", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-contacts/backend/use-cases")>()),
  loadContactsByIds: vi.fn().mockResolvedValue([]),
  getContactById: vi.fn().mockResolvedValue(null),
  updateContactById: vi.fn(),
}));

vi.mock("@mms/mod-contacts/backend/services", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-contacts/backend/services")>()),
  loadContactsByIds: vi.fn().mockResolvedValue([]),
  getContactById: vi.fn().mockResolvedValue(null),
  updateContactById: vi.fn(),
}));

vi.mock("../services/globalSettingsService.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/globalSettingsService.js")>()),
  assertPasswordMeetsPolicy: vi.fn().mockResolvedValue(undefined),
}));

import { changeTenantUserPassword, validateCredentials } from "../services/auth/userService.js";
import { asAuthUser } from "../services/auth/userServiceShared.js";

describe("userService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHashPassword.mockImplementation(async (password: string) => `hashed:${password}`);
    mockVerifyPassword.mockResolvedValue(true);
    mockGetRequestTenant.mockReturnValue("dar-ul-quran");
    mockFindTenantUserByLoginEmail.mockResolvedValue(null);
    mockUpdateTenantUserRowById.mockResolvedValue({ status: "updated", row: {} });
    vi.mocked(loadContactsByIds).mockResolvedValue([]);
  });

  it("matches login by loginEmail not contact CRM email", async () => {
    mockListTenantUsers.mockResolvedValue([
      {
        id: "auth-1",
        role: "admin",
        contactId: "42",
        loginEmail: "admin@workspace.local",
        emailVerifiedAt: "2026-01-01T00:00:00.000Z",
        workspaceSubdomain: "dar-ul-quran",
        passwordHash: "salt:hash",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    vi.mocked(loadContactsByIds).mockResolvedValue([
      {
        id: "42",
        name: "Syed Ahmed Ali Naqvi",
        emails: [{ address: "different@contact.local" }],
      } as Contact,
    ]);

    const result = await validateCredentials("admin@workspace.local", "secret", "dar-ul-quran");

    expect(mockVerifyPassword).toHaveBeenCalledWith("secret", "salt:hash");
    expect(loadContactsByIds).toHaveBeenCalledWith(["42"]);
    expect(result).toMatchObject({
      id: "auth-1",
      email: "admin@workspace.local",
      loginEmail: "admin@workspace.local",
      name: "Syed Ahmed Ali Naqvi",
    });
  });

  it("does not sign in with contact email when loginEmail differs", async () => {
    mockListTenantUsers.mockResolvedValue([
      {
        id: "auth-1",
        role: "admin",
        contactId: "42",
        loginEmail: "admin@workspace.local",
        emailVerifiedAt: "2026-01-01T00:00:00.000Z",
        workspaceSubdomain: "dar-ul-quran",
        passwordHash: "salt:hash",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    mockFindTenantUserById.mockResolvedValue(null);
    vi.mocked(loadContactsByIds).mockResolvedValue([
      {
        id: "42",
        name: "Admin",
        emails: [{ address: "different@contact.local" }],
      } as Contact,
    ]);

    const result = await validateCredentials("different@contact.local", "secret", "dar-ul-quran");

    expect(result).toBeNull();
  });

  it("clears the forced password change flag after changing the password", async () => {
    mockFindTenantUserById.mockResolvedValue({
      id: "teacher-1",
      name: "Teacher User",
      email: "teacher@workspace.local",
      loginEmail: "teacher@workspace.local",
      role: "teacher",
      workspaceSubdomain: "dar-ul-quran",
      passwordHash: "old-hash",
      mustChangePassword: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    await changeTenantUserPassword("teacher-1", "OldTemp123!", "NewTeacher123!");

    expect(mockVerifyPassword).toHaveBeenCalledWith("OldTemp123!", "old-hash");
    expect(mockHashPassword).toHaveBeenCalledWith("NewTeacher123!");
    expect(mockUpdateTenantUserRowById).toHaveBeenCalledWith(
      "dar-ul-quran",
      "teacher-1",
      expect.objectContaining({
        passwordHash: "hashed:NewTeacher123!",
        mustChangePassword: false,
      }),
    );
  });
});

describe("asAuthUser temporary role expiry", () => {
  const baseRow = {
    id: "u-expiring",
    name: "Visiting Registrar",
    loginEmail: "registrar@workspace.local",
    email: "registrar@workspace.local",
    role: "registrar",
    status: "active",
    workspaceSubdomain: "dar-ul-quran",
    passwordHash: "salt:hash",
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  it("refuses to authenticate an account whose temporary role has ended", () => {
    expect(
      asAuthUser({
        ...baseRow,
        temporaryRole: true,
        roleExpiry: "2020-01-01T23:59:59.999Z",
      } as never),
    ).toBeNull();
  });

  it("accepts an account whose temporary role is still running", () => {
    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const user = asAuthUser({ ...baseRow, temporaryRole: true, roleExpiry: future } as never);
    expect(user).not.toBeNull();
    expect(user?.role).toBe("registrar");
  });

  it("ignores a corrupted expiry rather than locking the account out", () => {
    expect(asAuthUser({ ...baseRow, roleExpiry: "not-a-date" } as never)).not.toBeNull();
  });
});
