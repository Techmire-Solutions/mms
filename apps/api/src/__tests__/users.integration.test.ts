import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { WorkspaceUser, ActivityLog } from "@mms/contracts";
import { adminToken, teacherToken, signTenantToken } from "./helpers/tokens.js";
import { HttpDomainError } from "@mms/be-core/http/errors";

vi.mock("../db/database.js", () => ({
  initDb: vi.fn().mockResolvedValue(undefined),
  pingDatabase: vi.fn().mockResolvedValue(true),
}));

vi.mock("@mms/be-core/rbac", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/be-core/rbac")>();
  return {
    ...actual,
    canDeleteCollection: vi.fn((...args: Parameters<typeof actual.canDeleteCollection>) =>
      actual.canDeleteCollection(...args),
    ),
  };
});

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),

  withTenant: vi
    .fn()
    .mockImplementation(async (_tenant: string, callback: (tx: unknown) => Promise<unknown>) =>
      callback({} as any),
    ),
}));

vi.mock("../services/auth/authArtifactService.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/auth/authArtifactService.js")>()),
  deleteRefreshTokensForUser: vi.fn(),
  purgeExpiredAuthArtifacts: vi.fn().mockResolvedValue(undefined),
  putAuthArtifact: vi.fn(),
  takeAuthArtifact: vi.fn(),

  authArtifactUserScopeKey: vi.fn(() => ""),
  authArtifactWorkspaceScopeKey: vi.fn(() => ""),
  deleteAuthArtifact: vi.fn().mockResolvedValue(undefined),
  findAuthArtifactByLookupKey: vi.fn().mockResolvedValue(null),
  tryClaimAuthArtifactByLookupKey: vi.fn().mockResolvedValue(null),
  updateAuthArtifactPayload: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../services/workspaceService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/workspaceService.js")>();
  const demoWorkspace = {
    id: "ws-demo",
    subdomain: "demo",
    madrasaName: "Demo Madrasa",
    createdAt: "2026-01-01T00:00:00.000Z",
    enabled: true,
  };
  return {
    ...actual,
    getWorkspaceBySubdomain: vi
      .fn()
      .mockImplementation(async (subdomain: string) =>
        subdomain === "demo" ? demoWorkspace : null,
      ),
  };
});

const mockLoadWorkspaceUsers = vi.fn();
const mockUpsertWorkspaceUsers = vi.fn();
const mockLoadLogs = vi.fn();
const mockUpsertLogs = vi.fn();
const mockCreateWorkspaceUser = vi.fn();
const mockUpdateWorkspaceUser = vi.fn();
const mockInviteWorkspaceUser = vi.fn();
const mockDeleteUserById = vi.fn();
const mockRestoreUserById = vi.fn();
const mockBulkSoftDeleteUsers = vi.fn();
const mockBulkRestoreUsers = vi.fn();
const mockResetUserPasswordById = vi.fn();

vi.mock("@mms/mod-iam/backend/tenant/use-cases/usersUseCases", () => ({
  usersUseCases: {
    loadUsersPage: vi.fn().mockImplementation(async (query: { includeDeleted?: boolean }) => {
      const users = await mockLoadWorkspaceUsers(query);
      return { users, total: users.length, page: 1, limit: 50, hasMore: false };
    }),
    loadWorkspaceUsers: (...args: unknown[]) => mockLoadWorkspaceUsers(...args),
    upsertWorkspaceUsers: (...args: unknown[]) => mockUpsertWorkspaceUsers(...args),
    loadLogs: (...args: unknown[]) => mockLoadLogs(...args),
    upsertLogs: (...args: unknown[]) => mockUpsertLogs(...args),
    deleteUserById: (...args: unknown[]) => mockDeleteUserById(...args),
    restoreUserById: (...args: unknown[]) => mockRestoreUserById(...args),
    bulkSoftDeleteUsers: (...args: unknown[]) => mockBulkSoftDeleteUsers(...args),
    bulkRestoreUsers: (...args: unknown[]) => mockBulkRestoreUsers(...args),
    resetUserPasswordById: (...args: unknown[]) => mockResetUserPasswordById(...args),
    countUsers: vi.fn().mockResolvedValue(0),
    loadUsersCommandMetrics: vi.fn().mockResolvedValue({}),
    loadUsersByIds: vi.fn().mockResolvedValue([]),
    createWorkspaceUser: (...args: unknown[]) => mockCreateWorkspaceUser(...args),
    updateWorkspaceUser: (...args: unknown[]) => mockUpdateWorkspaceUser(...args),
    inviteWorkspaceUser: (...args: unknown[]) => mockInviteWorkspaceUser(...args),
    verifyUserEmailById: vi.fn(),
  },
}));

const mockGetUserColumnPreferencesForModule = vi.fn();
const mockSetUserColumnPreferencesForModule = vi.fn();

vi.mock("../services/userColumnPreferencesService.js", () => ({
  getUserColumnPreferencesForModule: (...args: unknown[]) =>
    mockGetUserColumnPreferencesForModule(...args),
  setUserColumnPreferencesForModule: (...args: unknown[]) =>
    mockSetUserColumnPreferencesForModule(...args),
}));

const mockGetTenantRoleCatalog = vi.fn();
const mockGetTenantRoleMatrix = vi.fn();

vi.mock("../lib/tenantRoleCatalog.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/tenantRoleCatalog.js")>();
  return {
    ...actual,
    getTenantRoleCatalog: (...args: unknown[]) => mockGetTenantRoleCatalog(...args),
  };
});

vi.mock("../services/rbacService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/rbacService.js")>();
  return {
    ...actual,
    getTenantRoleMatrix: (...args: unknown[]) => mockGetTenantRoleMatrix(...args),
  };
});

const sampleUser: WorkspaceUser = {
  id: "u-1",
  contactId: "c-1",
  name: "Ahmed User",
  email: "ahmed@test.com",
  loginEmail: "ahmed@test.com",
  phone: "3001234567",
  role: "teacher",
  status: "active",
  twoFactorEnabled: false,
  lastLogin: "2026-06-26T12:00:00.000Z",
  createdDate: "2026-06-26",
  failedLoginAttempts: 0,
  activeSessions: 1,
  avatarInitials: "AU",
};

const sampleLog: ActivityLog = {
  id: "log-1",
  userId: "u-1",
  userName: "Ahmed User",
  action: "login",
  module: "auth",
  detail: "User logged in",
  ts: "2026-06-26T12:00:00.000Z",
  ip: "127.0.0.1",
};

describe("users REST routes", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret";
    mockLoadWorkspaceUsers.mockReset().mockResolvedValue([sampleUser]);
    mockUpsertWorkspaceUsers.mockReset().mockResolvedValue([sampleUser]);
    mockLoadLogs.mockReset().mockResolvedValue([sampleLog]);
    mockUpsertLogs.mockReset().mockResolvedValue([sampleLog]);
    mockCreateWorkspaceUser.mockReset().mockResolvedValue({ user: sampleUser });
    mockUpdateWorkspaceUser.mockReset().mockResolvedValue(sampleUser);
    mockInviteWorkspaceUser.mockReset();
    mockDeleteUserById.mockReset().mockResolvedValue(true);
    mockRestoreUserById.mockReset().mockResolvedValue(true);
    mockBulkSoftDeleteUsers.mockReset().mockResolvedValue({ succeeded: 1, failed: 0 });
    mockBulkRestoreUsers.mockReset().mockResolvedValue({ succeeded: 1, failed: 0 });
    mockResetUserPasswordById.mockReset().mockResolvedValue(true);
    mockGetUserColumnPreferencesForModule.mockReset().mockResolvedValue([]);
    mockSetUserColumnPreferencesForModule.mockReset().mockResolvedValue(undefined);
    mockGetTenantRoleCatalog.mockReset().mockResolvedValue([
      {
        id: "custom_users_reader",
        labelKey: "users.role.custom",
        descriptionKey: "users.role.customDesc",
        customLabel: "Users Reader",
        isSystem: false,
        badgeVariant: "muted",
        permissions: { users: ["read"] },
      },
    ]);
    mockGetTenantRoleMatrix.mockReset().mockResolvedValue({
      "u-admin": { role: "admin", deletedAt: null },
      "u-teacher": { role: "teacher", deletedAt: null },
      "u-viewer": { role: "viewer", deletedAt: null },
      "u-custom_users_reader": { role: "custom_users_reader", deletedAt: null },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /api/users requires auth", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: { host: "demo.localhost" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("GET /api/users returns 403 for unauthorized roles", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("GET /api/users loads users for admin", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      users: [sampleUser],
      total: 1,
      page: 1,
      limit: 50,
      hasMore: false,
    });
    expect(mockLoadWorkspaceUsers).toHaveBeenCalled();
    await app.close();
  });

  it("GET /api/users forwards bounded id lookup", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/users?page=1&limit=2&ids=u-1%2Cu-2",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(mockLoadWorkspaceUsers).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 2, ids: "u-1,u-2" }),
    );
    await app.close();
  });

  it("GET /api/users?includeDeleted=true loads trash for admin", async () => {
    const deletedUser = {
      ...sampleUser,
      deletedAt: "2026-07-01T00:00:00.000Z",
      deletedBy: "u-admin",
    };
    mockLoadWorkspaceUsers.mockResolvedValueOnce([deletedUser]);
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/users?includeDeleted=true",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      users: [deletedUser],
      total: 1,
      page: 1,
      limit: 50,
      hasMore: false,
    });
    expect(mockLoadWorkspaceUsers).toHaveBeenCalledWith(
      expect.objectContaining({ includeDeleted: true }),
    );
    await app.close();
  });

  it("GET /api/users?includeDeleted=true returns 403 when user lacks delete permission", async () => {
    const rbac = await import("@mms/be-core/rbac");
    vi.mocked(rbac.canDeleteCollection).mockReturnValueOnce(false);
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/users?includeDeleted=true",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ type: "forbidden", message: "Insufficient permissions" });
    await app.close();
  });

  it("PUT /api/users/bulk updates users", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "PUT",
      url: "/api/users/bulk",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify([sampleUser]),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ users: [sampleUser] });
    // The bulk contract schema strips display/metric/derived fields down to the
    // editable allowlist before the handler forwards the payload.
    expect(mockUpsertWorkspaceUsers).toHaveBeenCalledWith(
      [
        {
          id: "u-1",
          contactId: "c-1",
          name: "Ahmed User",
          email: "ahmed@test.com",
          phone: "3001234567",
          role: "teacher",
          status: "active",
          twoFactorEnabled: false,
        },
      ],
      "admin",
      "u-admin",
      "127.0.0.1",
    );
    await app.close();
  });

  it("PUT /api/users/bulk strips credential and lifecycle fields", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "PUT",
      url: "/api/users/bulk",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify([
        {
          ...sampleUser,
          temporaryPassword: "Hacked123!",
          passwordHash: "injected-hash",
          deletedAt: "2026-01-01T00:00:00Z",
          workspaceSubdomain: "other",
        },
      ]),
    });
    expect(res.statusCode).toBe(200);
    const forwarded = mockUpsertWorkspaceUsers.mock.calls[0]?.[0]?.[0] as Record<string, unknown>;
    expect(forwarded).not.toHaveProperty("temporaryPassword");
    expect(forwarded).not.toHaveProperty("passwordHash");
    expect(forwarded).not.toHaveProperty("deletedAt");
    expect(forwarded).not.toHaveProperty("workspaceSubdomain");
    await app.close();
  });

  it("DELETE /api/users/:id soft-deletes a user", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "DELETE",
      url: "/api/users/u-1",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true });
    expect(mockDeleteUserById).toHaveBeenCalledWith("u-1", "u-admin", "admin", "127.0.0.1");
    await app.close();
  });

  it("POST /api/users/:id/restore restores a user", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/u-1/restore",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true });
    expect(mockRestoreUserById).toHaveBeenCalledWith("u-1", "admin", "u-admin", "127.0.0.1");
    await app.close();
  });

  it("POST /api/users/:id/restore returns 409 conflict when code is 23505", async () => {
    const error = new Error("duplicate key value violates unique constraint");
    Object.assign(error, { code: "23505" });
    mockRestoreUserById.mockRejectedValue(error);
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/u-1/restore",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual(expect.objectContaining({ type: "conflict" }));
    await app.close();
  });

  it("POST /api/users/:id/reset-password issues a temporary password for an admin", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/u-1/reset-password",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ temporaryPassword: "TemporaryPass1!" }),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true });
    expect(mockResetUserPasswordById).toHaveBeenCalledWith(
      "u-1",
      "TemporaryPass1!",
      "admin",
      "u-admin",
      "127.0.0.1",
      expect.any(Function),
    );
    await app.close();
  });

  it("POST /api/users/:id/reset-password returns a traceable server failure", async () => {
    const resetError = Object.assign(new Error("database write failed"), {
      type: "password_reset_failed",
      passwordResetStage: "credential_update",
    });
    mockResetUserPasswordById.mockRejectedValueOnce(resetError);
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/u-1/reset-password",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ temporaryPassword: "TemporaryPass1!" }),
    });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toMatchObject({ type: "password_reset_failed" });
    expect(res.json().message).toContain("Reference:");
    // Internal diagnostics stay in the server log, never in the response body.
    expect(res.json()).not.toHaveProperty("stage");
    expect(res.json()).not.toHaveProperty("dependency");
    expect(res.json().message).not.toContain("database write failed");
    await app.close();
  });

  it("POST /api/users/:id/reset-password denies users without manage permission", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/u-1/reset-password",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ temporaryPassword: "TemporaryPass1!" }),
    });
    expect(res.statusCode).toBe(403);
    expect(mockResetUserPasswordById).not.toHaveBeenCalled();
    await app.close();
  });

  it("POST /api/users/:id/reset-password rejects an administrator resetting self", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/u-admin/reset-password",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ temporaryPassword: "TemporaryPass1!" }),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ type: "self_password_reset" });
    expect(mockResetUserPasswordById).not.toHaveBeenCalled();
    await app.close();
  });

  it("POST /api/users/:id/reset-password validates the request body", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/u-1/reset-password",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(res.statusCode).toBe(400);
    expect(mockResetUserPasswordById).not.toHaveBeenCalled();
    await app.close();
  });

  it("POST /api/users/bulk-restore restores multiple users", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/bulk-restore",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ ids: ["u-1"] }),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true, succeeded: 1, failed: 0 });
    expect(mockBulkRestoreUsers).toHaveBeenCalledWith(["u-1"], "admin", "u-admin", "127.0.0.1");
    await app.close();
  });

  it("POST /api/users/invite requires users.manage", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/users/invite",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${signTenantToken(app, { role: "custom_users_reader" as never })}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        contactId: "c-1",
        role: "teacher",
        status: "inactive",
        sendEmail: true,
      }),
    });
    expect(res.statusCode).toBe(403);
    expect(mockInviteWorkspaceUser).not.toHaveBeenCalled();
    await app.close();
  });

  it("POST /api/users/invite passes the actor, origin and reports email delivery", async () => {
    const app = await buildApp();
    mockInviteWorkspaceUser.mockResolvedValue({
      user: sampleUser,
      inviteEmailSent: false,
      inviteEmailError: "SMTP unavailable",
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/users/invite",
      headers: {
        host: "demo.localhost",
        origin: "https://demo.mms.local",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        contactId: "c-1",
        role: "teacher",
        status: "inactive",
        sendEmail: true,
      }),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      inviteEmailSent: false,
      inviteEmailError: "SMTP unavailable",
    });
    expect(mockInviteWorkspaceUser).toHaveBeenCalledWith(
      expect.objectContaining({ contactId: "c-1", role: "teacher", sendEmail: true }),
      "u-admin",
      "admin",
      expect.any(String),
      "https://demo.mms.local",
    );
    await app.close();
  });

  it("POST /api/users/invite surfaces a duplicate login email as a 400", async () => {
    const app = await buildApp();
    mockInviteWorkspaceUser.mockRejectedValue(
      new HttpDomainError(400, "duplicate_user_email", 'User with email "a@b.c" already exists'),
    );

    const res = await app.inject({
      method: "POST",
      url: "/api/users/invite",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        contactId: "c-1",
        role: "teacher",
        status: "inactive",
        sendEmail: false,
      }),
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ type: "duplicate_user_email" });
    await app.close();
  });

  it("POST /api/users/bulk-delete reports partial failures instead of a silent success", async () => {
    const app = await buildApp();
    mockBulkSoftDeleteUsers.mockResolvedValue({ succeeded: 0, failed: 1 });

    const res = await app.inject({
      method: "POST",
      url: "/api/users/bulk-delete",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ ids: ["u-1"] }),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true, succeeded: 0, failed: 1 });
    await app.close();
  });

  it("DELETE /api/users/:id maps the self-delete guard to a 400", async () => {
    const app = await buildApp();
    mockDeleteUserById.mockRejectedValue(
      new HttpDomainError(400, "self_delete", "Cannot delete your own account"),
    );

    const res = await app.inject({
      method: "DELETE",
      url: "/api/users/u-1",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ type: "self_delete" });
    await app.close();
  });

  it("PATCH /api/users/:id forwards a temporary role grant", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "PATCH",
      url: "/api/users/u-1",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ role: "registrar", temporaryRole: true, roleExpiry: "2999-01-01" }),
    });

    expect(res.statusCode).toBe(200);
    expect(mockUpdateWorkspaceUser).toHaveBeenCalledWith(
      "u-1",
      expect.objectContaining({
        role: "registrar",
        temporaryRole: true,
        roleExpiry: "2999-01-01",
      }),
      "u-admin",
      "admin",
      expect.any(String),
    );
    await app.close();
  });

  it("GET /api/users/activity loads logs", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/users/activity",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ logs: [sampleLog] });
    expect(mockLoadLogs).toHaveBeenCalled();
    await app.close();
  });

  it("allows users.read on GET endpoints and denies mutations with 403", async () => {
    const app = await buildApp();
    const token = signTenantToken(app, { role: "custom_users_reader" as never });
    const headers = {
      host: "demo.localhost",
      authorization: `Bearer ${token}`,
    };

    const listRes = await app.inject({ method: "GET", url: "/api/users", headers });
    expect(listRes.statusCode).toBe(200);

    const metricsRes = await app.inject({ method: "GET", url: "/api/users/metrics", headers });
    expect(metricsRes.statusCode).toBe(200);

    const countRes = await app.inject({ method: "GET", url: "/api/users/count", headers });
    expect(countRes.statusCode).toBe(200);

    // Activity logs require audit.view in addition to users.read.
    const activityRes = await app.inject({ method: "GET", url: "/api/users/activity", headers });
    expect(activityRes.statusCode).toBe(403);

    const postRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ contactId: "c-1", role: "teacher", status: "active" }),
    });
    expect(postRes.statusCode).toBe(403);

    const patchRes = await app.inject({
      method: "PATCH",
      url: "/api/users/u-1",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ role: "teacher" }),
    });
    expect(patchRes.statusCode).toBe(403);

    const bulkPutRes = await app.inject({
      method: "PUT",
      url: "/api/users/bulk",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ ids: ["u-1"], status: "inactive" }),
    });
    expect(bulkPutRes.statusCode).toBe(403);

    const deleteRes = await app.inject({
      method: "DELETE",
      url: "/api/users/u-1",
      headers,
    });
    expect(deleteRes.statusCode).toBe(403);

    await app.close();
  });

  it("sanitizes unhandled 500 errors and translates 23505 conflicts to 409", async () => {
    const app = await buildApp();
    mockRestoreUserById.mockRejectedValueOnce(
      Object.assign(
        new Error('duplicate key value violates unique constraint "tenant_users_ws_email_uniq"'),
        {
          code: "23505",
        },
      ),
    );

    const conflictRes = await app.inject({
      method: "POST",
      url: "/api/users/u-1/restore",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(conflictRes.statusCode).toBe(409);
    expect(conflictRes.json()).toMatchObject({
      type: "conflict",
      message: "A record with this unique identifier already exists",
    });

    mockLoadWorkspaceUsers.mockRejectedValueOnce(
      new Error("SELECT * FROM tenant_users WHERE secret=123 crashed"),
    );
    const serverErrRes = await app.inject({
      method: "GET",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${adminToken(app)}`,
      },
    });
    expect(serverErrRes.statusCode).toBe(500);
    expect(serverErrRes.body).not.toContain("SELECT * FROM tenant_users");
    expect(serverErrRes.body).not.toContain("secret=123");

    await app.close();
  });
});
