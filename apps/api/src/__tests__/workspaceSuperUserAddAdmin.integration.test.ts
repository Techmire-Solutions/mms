const REDIS_STORE = vi.hoisted(() => new Map<string, string>());
vi.mock("../../../../packages/be-core/dist/redis/client.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../packages/be-core/dist/redis/client.js")>()),
  checkIsRedisConnected: () => true,
  getRedisClient: () => ({
    get: async (k: string) => REDIS_STORE.get(k) ?? null,
    set: async (k: string, v: string) => {
      REDIS_STORE.set(k, v);
      return "OK";
    },
    del: async (k: string) => (REDIS_STORE.delete(k) ? 1 : 0),
    publish: async () => 1,
  }),
  getRedisConnectionState: () => "ready",
}));
vi.mock("../../../../packages/be-core/dist/redis/cacheOperations.js", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../packages/be-core/dist/redis/cacheOperations.js")
  >()),
  redisGet: async (k: string) => REDIS_STORE.get(k) ?? null,
  redisSet: async (k: string, v: string) => {
    REDIS_STORE.set(k, v);
  },
  redisDel: async (k: string) => {
    REDIS_STORE.delete(k);
  },
  redisExists: async (k: string) => REDIS_STORE.has(k),
  redisBatch: async () => [],
}));
vi.mock("../lib/redis.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/redis.js")>()),
  redisGet: async (k: string) => REDIS_STORE.get(k) ?? null,
  redisGetStrict: async (k: string) => REDIS_STORE.get(k) ?? null,
  redisSet: async (k: string, v: string) => {
    REDIS_STORE.set(k, v);
  },
  redisDel: async (k: string) => {
    REDIS_STORE.delete(k);
  },
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyTitleCaseRecursive, DEFAULT_GLOBAL_SETTINGS, type Contact } from "@mms/contracts";
import {
  rowToTenantUser,
  type TenantUserRow,
} from "@mms/mod-iam/backend/tenant/repository/db/tenantUserRepositoryHydrate";
import { splitProfileFields } from "@mms/mod-iam/backend/tenant/repository/db/tenantUserProfileHelpers";
import { invalidateTenantRbac, getTenantRoleMatrix } from "../services/rbacService.js";
import { verifyOtpCode, hashOtpCode } from "../services/auth/authCookieService.js";

const tenantUserStore = vi.hoisted(() => new Map<string, Record<string, unknown>>());
const contactsStore = vi.hoisted(() => new Map<string, Contact>());
const artifactStore = vi.hoisted(
  () =>
    new Map<
      string,
      { id: string; kind: string; lookupKey?: string; payload: Record<string, unknown> }
    >(),
);

vi.mock("../db/database.js", () => ({
  initDb: vi.fn().mockResolvedValue(undefined),
  pingDatabase: vi.fn().mockResolvedValue(true),
}));

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),
  withTenant: vi
    .fn()
    .mockImplementation(async (_tenant: string, callback: (tx: unknown) => Promise<unknown>) =>
      callback({}),
    ),
  withTenantRead: vi
    .fn()
    .mockImplementation(async (_tenant: string, callback: (tx: unknown) => Promise<unknown>) =>
      callback({}),
    ),
}));

vi.mock("@mms/be-core/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/audit")>()),
  recordModernAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../../../packages/be-core/dist/audit/index.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../packages/be-core/dist/audit/index.js")>()),
  recordModernAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock(
  "../../../../packages/modules/iam/dist/backend/tenant/use-cases/userActivityLogUseCases.js",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("../../../../packages/modules/iam/dist/backend/tenant/use-cases/userActivityLogUseCases.js")
    >()),
    recordUserActivityLog: vi.fn().mockResolvedValue(undefined),
  }),
);

vi.mock("../services/workspaceService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/workspaceService.js")>();
  const workspacesBySub: Record<
    string,
    { id: string; subdomain: string; madrasaName: string; createdAt: string; enabled: boolean }
  > = {
    demo: {
      id: "ws-demo",
      subdomain: "demo",
      madrasaName: "Demo Madrasa",
      createdAt: "2026-01-01T00:00:00.000Z",
      enabled: true,
    },
    other: {
      id: "ws-other",
      subdomain: "other",
      madrasaName: "Other Madrasa",
      createdAt: "2026-01-01T00:00:00.000Z",
      enabled: true,
    },
  };
  return {
    ...actual,
    assertWorkspaceActive: vi.fn(async (subdomain: string) => {
      const ws = workspacesBySub[subdomain.trim().toLowerCase()];
      if (!ws) throw Object.assign(new Error("Workspace not found"), { statusCode: 404 });
      return ws;
    }),
    getWorkspaceBySubdomain: vi.fn(
      async (subdomain: string) => workspacesBySub[subdomain.trim().toLowerCase()] ?? null,
    ),
  };
});

vi.mock("../services/globalSettingsService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/globalSettingsService.js")>();
  return {
    ...actual,
    loadGlobalSettings: vi.fn().mockResolvedValue(DEFAULT_GLOBAL_SETTINGS),
    getJwtExpiresIn: vi.fn().mockResolvedValue("1h"),
    assertPasswordMeetsPolicy: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("@mms/mod-iam/backend/tenant/services/usersSettingsService", () => ({
  getTenantUsersSettings: vi.fn().mockResolvedValue({
    requireEmailVerification: true,
    workspaceRoles: [],
  }),
}));

vi.mock("../services/auth/authArtifactService.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/auth/authArtifactService.js")>()),
  putAuthArtifact: vi.fn(
    async (
      kind: string,
      payload: Record<string, unknown>,
      _ttlMs: number,
      opts?: { lookupKey?: string },
    ) => {
      const id = `art_${artifactStore.size + 1}`;
      artifactStore.set(id, { id, kind, lookupKey: opts?.lookupKey, payload });
      return id;
    },
  ),
  findAuthArtifactByLookupKey: vi.fn(async (kind: string, lookupKey: string) => {
    for (const entry of artifactStore.values()) {
      if (entry.kind === kind && entry.lookupKey === lookupKey) return entry;
    }
    return null;
  }),
  deleteAuthArtifact: vi.fn(async (id: string) => {
    artifactStore.delete(id);
  }),
  deleteRefreshTokensForUser: vi.fn().mockResolvedValue(undefined),
  purgeExpiredAuthArtifacts: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@mms/mod-contacts/backend/services", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-contacts/backend/services")>()),
  loadContactsByIds: vi.fn(async (ids: Array<string | number>) =>
    ids.map((id) => contactsStore.get(String(id))).filter((c): c is Contact => Boolean(c)),
  ),
  getContactById: vi.fn(async (id: string) => contactsStore.get(String(id)) ?? null),
}));

vi.mock("@mms/mod-faculty/backend/repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-faculty/backend/repository")>()),
  findFacultyByContactId: vi.fn().mockResolvedValue(null),
  listFacultyDesignations: vi.fn().mockResolvedValue([]),
}));

vi.mock("@mms/mod-faculty/backend/use-cases", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/mod-faculty/backend/use-cases")>();
  return {
    ...actual,
    resolveFacultyContactRoleAssignment: vi.fn().mockResolvedValue({ kind: "none" }),
    isFacultyProfileDeletedForUser: vi.fn().mockResolvedValue(false),
    facultyUseCases: {
      ...actual.facultyUseCases,
      isFacultyProfileDeletedForUser: vi.fn().mockResolvedValue(false),
    },
  };
});

vi.mock("../db/repositories/logsRepository.js", () => ({
  findActivityLogById: vi.fn().mockResolvedValue(null),
  findActivityLogsByIds: vi.fn().mockResolvedValue([]),
  listActivityLogsByWorkspace: vi.fn().mockResolvedValue([]),
  saveActivityLog: vi.fn().mockResolvedValue(undefined),
  bulkSaveActivityLogs: vi.fn().mockResolvedValue(undefined),
  replaceActivityLogsForWorkspace: vi.fn().mockResolvedValue(undefined),
}));

function persistRow(workspaceSubdomain: string, raw: TenantUserRow): void {
  const processed = applyTitleCaseRecursive(raw) as TenantUserRow;
  const { columns } = splitProfileFields({
    ...processed,
    workspaceSubdomain: workspaceSubdomain.trim().toLowerCase(),
  });
  const key = `${columns.workspaceSubdomain}:${columns.id}`;
  tenantUserStore.set(key, {
    ...columns,
    updatedAt: new Date(),
    deletedAt: columns.deletedAt ?? null,
    deletedBy: columns.deletedBy ?? null,
    deletionReason: null,
    restoredAt: null,
    restoredBy: null,
    deletedWithCascade: false,
  });
}

function hydrateRowsForTenant(workspaceSubdomain: string): TenantUserRow[] {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  const out: TenantUserRow[] = [];
  for (const row of tenantUserStore.values()) {
    if (row.workspaceSubdomain === subdomain && !row.deletedAt) {
      out.push(rowToTenantUser(row as never));
    }
  }
  return out;
}

function createRepoMockOverrides() {
  return {
    listTenantUsersPage: vi.fn(async (subdomain: string) => {
      const rows = hydrateRowsForTenant(subdomain);
      return { rows, total: rows.length };
    }),
    listTenantUsersByWorkspace: vi.fn(async (subdomain: string) => hydrateRowsForTenant(subdomain)),
    listAllTenantUsersByWorkspace: vi.fn(async (subdomain: string) =>
      hydrateRowsForTenant(subdomain),
    ),
    listTenantUserRoleRows: vi.fn(async (subdomain: string) =>
      hydrateRowsForTenant(subdomain).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        role: String(row.role ?? "user"),
        deletedAt: (row.deletedAt as string | null) ?? null,
        mustChangePassword: Boolean(row.mustChangePassword),
      })),
    ),
    findTenantUserRowById: vi.fn(async (subdomain: string, id: string) => {
      const row = tenantUserStore.get(`${subdomain.trim().toLowerCase()}:${id}`);
      return row ? rowToTenantUser(row as never) : null;
    }),
    findTenantUserByLoginEmail: vi.fn(
      async (subdomain: string, email: string, options?: { includeDeleted?: boolean }) => {
        const targetSub = subdomain.trim().toLowerCase();
        const targetEmail = email.trim().toLowerCase();
        for (const row of tenantUserStore.values()) {
          if (
            row.workspaceSubdomain === targetSub &&
            String(row.loginEmail ?? "").toLowerCase() === targetEmail &&
            (options?.includeDeleted || !row.deletedAt)
          ) {
            return rowToTenantUser(row as never);
          }
        }
        return null;
      },
    ),
    insertTenantUserRow: vi.fn(async (subdomain: string, user: TenantUserRow) => {
      persistRow(subdomain, user);
    }),
    upsertTenantUserRow: vi.fn(async (subdomain: string, user: TenantUserRow) => {
      persistRow(subdomain, user);
    }),
    upsertTenantUsersBatch: vi.fn(async (subdomain: string, users: TenantUserRow[]) => {
      for (const user of users) {
        persistRow(subdomain, user);
      }
    }),
    activateInvitedTenantUserRow: vi.fn(
      async (subdomain: string, id: string, passwordHash: string) => {
        const key = `${subdomain.trim().toLowerCase()}:${id}`;
        const existing = tenantUserStore.get(key);
        if (!existing) return false;
        tenantUserStore.set(key, {
          ...existing,
          passwordHash,
          mustChangePassword: false,
          emailVerifiedAt: new Date(),
          updatedAt: new Date(),
        });
        return true;
      },
    ),
  };
}

vi.mock("@mms/mod-iam/backend/tenant/repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-iam/backend/tenant/repository")>()),
  ...createRepoMockOverrides(),
}));

vi.mock(
  "../../../../packages/modules/iam/dist/backend/tenant/repository/index.js",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("../../../../packages/modules/iam/dist/backend/tenant/repository/index.js")
      >();
    const overrides = createRepoMockOverrides();
    return {
      ...actual,
      ...overrides,
      usersRepository: { ...actual.usersRepository, ...overrides },
    };
  },
);

vi.mock(
  "../../../../packages/modules/iam/dist/backend/tenant/repository/db/tenantUserSinglePersist.js",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("../../../../packages/modules/iam/dist/backend/tenant/repository/db/tenantUserSinglePersist.js")
    >()),
    ...createRepoMockOverrides(),
  }),
);

import { buildApp } from "../app.js";

describe("Workspace Super User Add-Admin authorization & tenant scoping", () => {
  beforeEach(async () => {
    REDIS_STORE.clear();
    tenantUserStore.clear();
    contactsStore.clear();
    artifactStore.clear();
    await invalidateTenantRbac("demo");
    await invalidateTenantRbac("other");

    persistRow("demo", {
      id: "u-super-user",
      workspaceSubdomain: "demo",
      loginEmail: "superuser@demo.org",
      email: "superuser@demo.org",
      passwordHash: "00:00",
      name: "Madrasa Super User",
      role: "SUPER_USER",
      status: "active",
      mustChangePassword: false,
      emailVerifiedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    persistRow("demo", {
      id: "u-teacher",
      workspaceSubdomain: "demo",
      loginEmail: "teacher@demo.org",
      email: "teacher@demo.org",
      passwordHash: "00:00",
      name: "Teacher User",
      role: "teacher",
      status: "active",
      mustChangePassword: false,
      emailVerifiedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    contactsStore.set("c-admin-1", {
      id: "c-admin-1",
      firstName: "Zayd",
      lastName: "Admin",
      name: "Zayd Admin",
      phones: [{ label: "Mobile", number: "3009998877", countryCode: "+92", isPrimary: true }],
      emails: [{ label: "Work", address: "zayd.admin@demo.org", isPrimary: true }],
    } as Contact);

    contactsStore.set("c-admin-2", {
      id: "c-admin-2",
      firstName: "Bilal",
      lastName: "Admin",
      name: "Bilal Admin",
      phones: [],
      emails: [{ label: "Work", address: "bilal.admin@demo.org", isPrimary: true }],
    } as Contact);
  });

  it("allows an authenticated workspace Super User (SUPER_USER / owner / super_admin) to add a new Admin within their workspace", async () => {
    const app = await buildApp();
    const superUserJwt = app.jwt.sign({
      id: "u-super-user",
      email: "superuser@demo.org",
      name: "Madrasa Super User",
      role: "SUPER_USER",
      workspaceSubdomain: "demo",
      twoFactorVerified: true,
      tokenType: "access",
      jti: "jti-su-add-admin-1",
      iat_ms: Date.now(),
    });

    const createRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        "x-tenant-id": "demo",
        authorization: `Bearer ${superUserJwt}`,
      },
      payload: {
        contactId: "c-admin-1",
        email: "zayd.admin@demo.org",
        role: "ADMIN",
        status: "active",
        workspaceSubdomain: "demo",
        setupMethod: "password",
        password: "AdminTempPassword123!",
        forceReset: true,
        twoFactorEnabled: false,
      },
    });

    expect(createRes.statusCode).toBe(200);
    expect(createRes.json().user).toMatchObject({
      email: "zayd.admin@demo.org",
      role: "admin",
      status: "active",
      mustChangePassword: true,
    });

    await app.close();
  });

  it("evicts stale mustChangePassword from RBAC cache on OTP activation so the Super User can immediately add an Admin", async () => {
    persistRow("demo", {
      id: "u-invited-su",
      workspaceSubdomain: "demo",
      loginEmail: "owner@demo.org",
      email: "owner@demo.org",
      passwordHash: "00:00",
      name: "Provisioned Super User",
      role: "super_admin",
      status: "active",
      mustChangePassword: true,
      emailVerifiedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    await invalidateTenantRbac("demo");

    // Warm the 1-hour RBAC matrix cache while mustChangePassword is still true
    const cachedBefore = await getTenantRoleMatrix("demo");
    expect(cachedBefore["u-invited-su"]?.mustChangePassword).toBe(true);

    const otpCode = "654321";
    const codeHash = hashOtpCode(otpCode);
    expect(verifyOtpCode(otpCode, codeHash)).toBe(true);
    artifactStore.set("art_otp_1", {
      id: "art_otp_1",
      kind: "tenant_password_otp",
      lookupKey: "tenant-otp:demo:owner@demo.org",
      payload: {
        userId: "u-invited-su",
        workspaceSubdomain: "demo",
        email: "owner@demo.org",
        codeHash,
        attempts: 0,
        createdAt: new Date().toISOString(),
      },
    });

    const app = await buildApp();
    const resetRes = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password/reset",
      headers: {
        host: "demo.localhost",
        origin: "http://demo.localhost",
        "content-type": "application/json",
      },
      payload: {
        email: "owner@demo.org",
        code: otpCode,
        password: "PermanentOwnerPass123!",
      },
    });

    expect(resetRes.statusCode).toBe(200);
    const accessCookie = resetRes.cookies.find((c) => c.name === "mms_access")?.value ?? "";
    const csrfCookie = resetRes.cookies.find((c) => c.name === "csrf_token")?.value ?? "";
    expect(accessCookie.length).toBeGreaterThan(10);
    expect(csrfCookie.length).toBeGreaterThan(10);

    const addAdminRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        origin: "http://demo.localhost",
        "x-csrf-token": csrfCookie,
        "x-tenant-id": "demo",
        "content-type": "application/json",
      },
      cookies: {
        mms_access: accessCookie,
        csrf_token: csrfCookie,
      },
      payload: {
        contactId: "c-admin-1",
        email: "zayd.admin@demo.org",
        role: "admin",
        status: "active",
        setupMethod: "password",
        password: "AdminTempPassword123!",
        forceReset: true,
        twoFactorEnabled: false,
      },
    });

    expect(addAdminRes.statusCode).toBe(200);
    expect(addAdminRes.json().user.role).toBe("admin");

    await app.close();
  });

  it("blocks cross-workspace and unauthorized attempts to add an Admin with 403", async () => {
    const app = await buildApp();
    const demoSuperUserJwt = app.jwt.sign({
      id: "u-super-user",
      email: "superuser@demo.org",
      name: "Madrasa Super User",
      role: "super_user",
      workspaceSubdomain: "demo",
      twoFactorVerified: true,
      tokenType: "access",
      jti: "jti-su-cross-1",
      iat_ms: Date.now(),
    });

    // 1. Cross-workspace host with a valid `demo` Super User token -> 403
    persistRow("other", {
      id: "u-super-user",
      workspaceSubdomain: "other",
      loginEmail: "superuser@other.org",
      email: "superuser@other.org",
      passwordHash: "00:00",
      name: "Other User",
      role: "super_admin",
      status: "active",
      mustChangePassword: false,
      emailVerifiedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    const crossHostRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: {
        host: "other.localhost",
        authorization: `Bearer ${demoSuperUserJwt}`,
      },
      payload: {
        contactId: "c-admin-1",
        email: "zayd.admin@other.org",
        role: "admin",
        status: "active",
        setupMethod: "password",
        password: "AdminTempPassword123!",
        forceReset: true,
        twoFactorEnabled: false,
      },
    });
    expect(crossHostRes.statusCode).toBe(403);

    // 2. Cross-workspace payload target on own host -> 403
    const crossPayloadRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${demoSuperUserJwt}`,
      },
      payload: {
        contactId: "c-admin-1",
        email: "zayd.admin@other.org",
        role: "admin",
        status: "active",
        workspaceSubdomain: "other",
        setupMethod: "password",
        password: "AdminTempPassword123!",
        forceReset: true,
        twoFactorEnabled: false,
      },
    });
    expect(crossPayloadRes.statusCode).toBe(403);
    expect(crossPayloadRes.json().type).toBe("cross_workspace_forbidden");

    // 3. Non-admin actor (`teacher`) inside the same workspace -> 403
    const teacherJwt = app.jwt.sign({
      id: "u-teacher",
      email: "teacher@demo.org",
      name: "Teacher User",
      role: "teacher",
      workspaceSubdomain: "demo",
      twoFactorVerified: true,
      tokenType: "access",
      jti: "jti-teacher-1",
      iat_ms: Date.now(),
    });

    const unauthorizedRoleRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${teacherJwt}`,
      },
      payload: {
        contactId: "c-admin-1",
        email: "zayd.admin@demo.org",
        role: "admin",
        status: "active",
        setupMethod: "password",
        password: "AdminTempPassword123!",
        forceReset: true,
        twoFactorEnabled: false,
      },
    });
    expect(unauthorizedRoleRes.statusCode).toBe(403);

    await app.close();
  });
});
