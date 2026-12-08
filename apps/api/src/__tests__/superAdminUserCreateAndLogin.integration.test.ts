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

const tenantUserStore = vi.hoisted(() => new Map<string, Record<string, unknown>>());
const contactsStore = vi.hoisted(() => new Map<string, Contact>());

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
  const demoWorkspace = {
    id: "ws-demo",
    subdomain: "demo",
    madrasaName: "Demo Madrasa",
    createdAt: "2026-01-01T00:00:00.000Z",
    enabled: true,
  };
  return {
    ...actual,
    assertWorkspaceActive: vi.fn().mockResolvedValue(demoWorkspace),
    getWorkspaceBySubdomain: vi
      .fn()
      .mockImplementation(async (subdomain: string) =>
        subdomain === "demo" ? demoWorkspace : null,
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
  putAuthArtifact: vi.fn().mockResolvedValue(undefined),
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
  };
}

vi.mock("@mms/mod-iam/backend/tenant/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/mod-iam/backend/tenant/repository")>();
  const overrides = createRepoMockOverrides();
  return {
    ...actual,
    ...overrides,
    usersRepository: { ...actual.usersRepository, ...overrides },
  };
});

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

describe("Super Admin user creation -> Sign-In authentication flow", () => {
  beforeEach(() => {
    REDIS_STORE.clear();
    tenantUserStore.clear();
    contactsStore.clear();

    persistRow("demo", {
      id: "u-super",
      workspaceSubdomain: "demo",
      loginEmail: "superadmin@demo.org",
      email: "superadmin@demo.org",
      passwordHash: "00:00",
      name: "Super Admin",
      role: "super_admin",
      status: "active",
      emailVerifiedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    contactsStore.set("c-101", {
      id: "c-101",
      firstName: "Muhammad",
      lastName: "Kashan",
      name: "Muhammad Kashan",
      phones: [{ label: "Mobile", number: "3001234567", countryCode: "+92", isPrimary: true }],
      emails: [],
    } as Contact);
  });

  it("allows a user created by Super Admin with an email and password to sign in and access /api/auth/me", async () => {
    const app = await buildApp();
    const superAdminJwt = app.jwt.sign({
      id: "u-super",
      email: "superadmin@demo.org",
      name: "Super Admin",
      role: "super_admin",
      workspaceSubdomain: "demo",
      twoFactorVerified: true,
      tokenType: "access",
      jti: "jti-super-1",
      iat_ms: Date.now(),
    });

    const createRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${superAdminJwt}`,
      },
      payload: {
        contactId: "c-101",
        email: "Kashan.Teacher@Demo.org",
        role: "teacher",
        status: "inactive",
        setupMethod: "password",
        password: "StrongPassword123!",
        forceReset: false,
        twoFactorEnabled: false,
      },
    });

    expect(createRes.statusCode, createRes.body).toBe(200);
    expect(createRes.json().user.status).toBe("active");

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { host: "demo.localhost" },
      payload: {
        email: "  KASHAN.TEACHER@DEMO.ORG  ",
        password: "StrongPassword123!",
      },
    });

    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.json()).toMatchObject({
      requires2FA: false,
      user: {
        email: "kashan.teacher@demo.org",
        loginEmail: "kashan.teacher@demo.org",
        role: "teacher",
        workspaceSubdomain: "demo",
      },
    });

    const accessCookie = loginRes.cookies.find((c) => c.name === "mms_access");
    expect(typeof accessCookie?.value).toBe("string");

    const meRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { host: "demo.localhost" },
      cookies: { mms_access: accessCookie?.value ?? "" },
    });

    expect(meRes.statusCode).toBe(200);
    expect(meRes.json()).toMatchObject({
      isAuthenticated: true,
      user: {
        email: "kashan.teacher@demo.org",
        role: "teacher",
      },
    });

    await app.close();
  });

  it("allows a user created by Super Admin with a username (no @) and password to sign in", async () => {
    const app = await buildApp();
    const superAdminJwt = app.jwt.sign({
      id: "u-super",
      email: "superadmin@demo.org",
      name: "Super Admin",
      role: "super_admin",
      workspaceSubdomain: "demo",
      twoFactorVerified: true,
      tokenType: "access",
      jti: "jti-super-2",
      iat_ms: Date.now(),
    });

    const createRes = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: {
        host: "demo.localhost",
        authorization: `Bearer ${superAdminJwt}`,
      },
      payload: {
        contactId: "c-101",
        username: "Kashan_Teacher",
        role: "teacher",
        status: "active",
        setupMethod: "password",
        password: "StrongPassword123!",
        forceReset: false,
        twoFactorEnabled: false,
      },
    });

    expect(createRes.statusCode, createRes.body).toBe(200);

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { host: "demo.localhost" },
      payload: {
        username: "  kashan_teacher  ",
        password: "StrongPassword123!",
      },
    });

    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.json()).toMatchObject({
      requires2FA: false,
      user: {
        loginEmail: "kashan_teacher",
        role: "teacher",
        workspaceSubdomain: "demo",
      },
    });

    await app.close();
  });
});
