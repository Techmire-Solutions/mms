import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { accountantToken, adminToken, signTenantToken, teacherToken } from "./helpers/tokens.js";

vi.mock("../db/database.js", () => ({
  initDb: vi.fn().mockResolvedValue(undefined),
  pingDatabase: vi.fn().mockResolvedValue(true),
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
  const { createDemoWorkspaceMock } = await import("./helpers/buildTestMocks.js");
  const { getWorkspaceBySubdomain } = createDemoWorkspaceMock();
  return { ...actual, getWorkspaceBySubdomain };
});

const mockModuleRow = vi.fn();
vi.mock("../db/repositories/workspaceModuleAccessRepository.js", () => ({
  getWorkspaceModuleAccessRow: (...args: unknown[]) => mockModuleRow(...args),
}));

const mockRoleMatrix = vi.fn();
vi.mock("../services/rbacService.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/rbacService.js")>();
  return { ...actual, getTenantRoleMatrix: (...args: unknown[]) => mockRoleMatrix(...args) };
});

const mockRoleCatalog = vi.fn();
vi.mock("../lib/tenantRoleCatalog.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/tenantRoleCatalog.js")>()),
  getTenantRoleCatalog: (...args: unknown[]) => mockRoleCatalog(...args),
}));

const mockLoadStudentsPage = vi.fn();
const mockBulkSoftDeleteStudents = vi.fn();
vi.mock("@mms/mod-students/backend/use-cases", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/mod-students/backend/use-cases")>();
  return {
    ...actual,
    studentUseCases: {
      ...actual.studentUseCases,
      loadStudentsPage: (...args: unknown[]) => mockLoadStudentsPage(...args),
      bulkSoftDeleteStudents: (...args: unknown[]) => mockBulkSoftDeleteStudents(...args),
      sanitizeStudentsForViewer: async (students: unknown) => students,
    },
  };
});

vi.mock("@mms/be-core/audit", () => ({
  recordModernAuditEvent: vi
    .fn()
    .mockResolvedValue({ hashPrevious: "0", hashCurrent: "1", canonicalPayload: "{}" }),
  mapActionStringToAuditType: () => "UPDATE",
  getLatestShardHash: vi.fn().mockResolvedValue("0".repeat(64)),
}));

const mockLoadDashboardSummary = vi.fn();
vi.mock("../services/dashboardSummaryService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  loadDashboardSummary: (...args: unknown[]) => mockLoadDashboardSummary(...args),
}));

import { broadcastTenantUpdate } from "../lib/livePush.js";
import { clearModuleAvailabilityCache } from "../lib/moduleAvailabilityService.js";

const HOST = { host: "demo.localhost" };
const matrix = (overrides: Record<string, string> = {}) => ({
  "u-admin": { role: overrides["u-admin"] ?? "admin", deletedAt: null },
  "u-teacher": { role: overrides["u-teacher"] ?? "teacher", deletedAt: null },
  "u-accountant": { role: overrides["u-accountant"] ?? "accountant", deletedAt: null },
});

async function call(
  method: "GET" | "POST",
  url: string,
  token: (app: Awaited<ReturnType<typeof buildApp>>) => string,
  payload?: unknown,
) {
  const app = await buildApp();
  const res = await app.inject({
    method,
    url,
    headers: {
      ...HOST,
      authorization: `Bearer ${token(app)}`,
      ...(payload ? { "content-type": "application/json" } : {}),
    },
    ...(payload ? { payload: payload as Record<string, unknown> } : {}),
  });
  await app.close();
  return res;
}

describe("module access guard (direct API requests)", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret";
    clearModuleAvailabilityCache();
    mockModuleRow.mockResolvedValue({ grantedModules: null, enabledModules: null });
    mockRoleMatrix.mockResolvedValue(matrix());
    mockLoadStudentsPage.mockResolvedValue({
      students: [],
      total: 0,
      page: 1,
      limit: 25,
      hasMore: false,
    });
    mockBulkSoftDeleteStudents.mockResolvedValue({ succeeded: 1, failed: 0 });
  });

  it("denies a module the platform has not granted even when the tenant enabled it", async () => {
    mockModuleRow.mockResolvedValue({
      grantedModules: { finance: false },
      enabledModules: { finance: true },
    });
    const res = await call("GET", "/api/finance/invoices", adminToken);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({
      type: "forbidden",
      code: "MODULE_NOT_GRANTED",
      moduleId: "finance",
      message: "The finance module is not permitted by the platform.",
    });
  });

  it("denies a disabled module even for an admin with every permission", async () => {
    mockModuleRow.mockResolvedValue({ grantedModules: null, enabledModules: { finance: false } });
    const res = await call("GET", "/api/finance/invoices", adminToken);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: "MODULE_DISABLED", moduleId: "finance" });
  });

  it("denies reads when the module is enabled but the read permission is missing", async () => {
    const res = await call("GET", "/api/accounting/accounts", teacherToken);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: "PERMISSION_DENIED", moduleId: "accounting" });
  });

  it("denies writes lacking the write permission before any side effect", async () => {
    const res = await call("POST", "/api/students/bulk-delete", accountantToken, { ids: ["s1"] });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: "PERMISSION_DENIED", moduleId: "students" });
    expect(mockBulkSoftDeleteStudents).not.toHaveBeenCalled();
  });

  it("allows reads and writes when grant, enablement, and permission are satisfied", async () => {
    const read = await call("GET", "/api/students", teacherToken);
    expect(read.statusCode).toBe(200);
    const write = await call("POST", "/api/students/bulk-delete", adminToken, { ids: ["s1"] });
    expect(write.statusCode).toBe(200);
    expect(mockBulkSoftDeleteStudents).toHaveBeenCalledTimes(1);
  });

  it("applies the gate to aliased and nested module routes", async () => {
    mockModuleRow.mockResolvedValue({ grantedModules: null, enabledModules: { faculty: false } });
    for (const url of [
      "/api/faculty",
      "/api/v1/tenant/faculty",
      "/api/tenant/faculty/lookups",
      "/api/faculty/departments",
    ]) {
      const res = await call("GET", url, adminToken);
      expect(res.statusCode, url).toBe(403);
      expect(res.json(), url).toMatchObject({ code: "MODULE_DISABLED", moduleId: "faculty" });
    }
  });

  it("denies contacts before the handler when the role lacks contacts.read", async () => {
    // `teacher` has no `contacts.read`, so the gate rejects before the contacts
    // list use case runs (no DB access needed to prove this).
    const res = await call("GET", "/api/contacts", teacherToken);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: "PERMISSION_DENIED", moduleId: "contacts" });
  });

  it("keeps the required contacts module enabled even when a tenant disables it", async () => {
    mockModuleRow.mockResolvedValue({ grantedModules: null, enabledModules: { contacts: false } });
    const res = await call("GET", "/api/contacts", teacherToken);
    // Contacts is a required core module: the denial is the role permission, never
    // MODULE_DISABLED — matching `buildModuleAvailability`'s required semantics.
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: "PERMISSION_DENIED", moduleId: "contacts" });
  });

  it("rejects a token from another workspace without reading module data", async () => {
    const res = await call("GET", "/api/students", (app) =>
      signTenantToken(app, { role: "admin", id: "u-admin", workspaceSubdomain: "other" }),
    );
    expect(res.statusCode).toBe(403);
    expect(mockLoadStudentsPage).not.toHaveBeenCalled();
  });

  it("applies a module being disabled mid-session on the next request, without logout", async () => {
    expect((await call("GET", "/api/hasanat/batches", adminToken)).statusCode).not.toBe(403);
    mockModuleRow.mockResolvedValue({ grantedModules: null, enabledModules: { hasanat: false } });
    broadcastTenantUpdate("demo", "object", "global_settings");
    const res = await call("GET", "/api/hasanat/batches", adminToken);
    expect(res.json()).toMatchObject({ code: "MODULE_DISABLED", moduleId: "hasanat" });
  });

  it("uses the current role, so a demotion applies before the token expires", async () => {
    mockRoleMatrix.mockResolvedValue(matrix({ "u-admin": "teacher" }));
    const res = await call("GET", "/api/accounting/accounts", adminToken);
    expect(res.json()).toMatchObject({ code: "PERMISSION_DENIED", moduleId: "accounting" });
  });

  it("strips dashboard summary sections the caller may not read", async () => {
    const full = {
      students: { total: 1 },
      faculty: { total: 1 },
      contacts: { total: 1 },
      sessions: { total: 1 },
      attendance: { total: 1 },
      finance: { due: 5 },
      hasanat: { cards: 2 },
      questionBank: { total: 1 },
      accounting: { cash: 9 },
      tasks: { total: 1 },
    } as Record<string, unknown>;
    mockLoadDashboardSummary.mockImplementation(async (_date: string, sections: string[] = []) =>
      Object.fromEntries(sections.map((section) => [section, full[section]])),
    );
    mockModuleRow.mockResolvedValue({ grantedModules: { hasanat: false }, enabledModules: null });
    const res = await call("GET", "/api/dashboard/summary", teacherToken);
    expect(res.statusCode, res.body).toBe(200);
    const summary = res.json().summary as Record<string, unknown>;
    expect(summary.students).toEqual({ total: 1 });
    expect(summary.finance).toBeUndefined();
    expect(summary.accounting).toBeUndefined();
    expect(summary.hasanat).toBeUndefined();
  });

  it("serves authoritative module availability to any signed-in user", async () => {
    mockModuleRow.mockResolvedValue({
      grantedModules: { accounting: false },
      enabledModules: { finance: false },
    });
    const res = await call("GET", "/api/module-access", teacherToken);
    expect(res.statusCode).toBe(200);
    const { modules } = res.json() as {
      modules: Record<string, { granted: boolean; enabled: boolean }>;
    };
    expect(modules.accounting).toEqual({ granted: false, enabled: false });
    expect(modules.finance).toEqual({ granted: true, enabled: false });
    expect(modules.students).toEqual({ granted: true, enabled: true });
  });

  it("tells every signed-in user what their own current role allows", async () => {
    const res = await call("GET", "/api/module-access", accountantToken);
    const { permissions } = res.json() as { permissions: string[] };
    expect(permissions).toEqual(expect.arrayContaining(["accounting.read", "accounting.post"]));
    expect(permissions).not.toContain("accounting.manage");
    expect(permissions).not.toContain("users.read");
  });

  it("reports the demoted role's permissions before the token expires", async () => {
    mockRoleMatrix.mockResolvedValue(matrix({ "u-accountant": "auditor" }));
    const res = await call("GET", "/api/module-access", accountantToken);
    const { permissions } = res.json() as { permissions: string[] };
    expect(permissions).toContain("accounting.read");
    expect(permissions).not.toContain("accounting.write");
    expect(permissions).not.toContain("accounting.post");
  });

  it("reports a workspace's own role from its saved catalog", async () => {
    mockRoleMatrix.mockResolvedValue({ "u-clerk": { role: "accounts_clerk", deletedAt: null } });
    mockRoleCatalog.mockResolvedValue([
      {
        id: "accounts_clerk",
        labelKey: "users.role.accountant",
        descriptionKey: "users.role.accountant",
        isSystem: false,
        badgeVariant: "muted",
        permissions: { accounting: ["create", "read"] },
      },
    ]);
    const res = await call("GET", "/api/module-access", (app) =>
      signTenantToken(app, { role: "accounts_clerk", id: "u-clerk" }),
    );
    expect(res.json().permissions).toEqual(["accounting.read", "accounting.write"]);
  });
});
