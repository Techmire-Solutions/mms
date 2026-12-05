import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { hashPassword } from "../services/auth/passwordService.js";
import { buildApp } from "../app.js";

const { mockUsers } = vi.hoisted(() => ({
  mockUsers: [] as Array<{
    id: string;
    email: string;
    name: string;
    passwordHash: string;
    role: "super_user" | "admin";
    permissions: Record<string, boolean>;
    mustChangePassword?: boolean;
    sessionVersion: number;
    disabledAt?: string | null;
    emailVerifiedAt?: string;
    createdAt: string;
  }>,
}));

vi.mock("../db/database.js", () => ({
  initDb: vi.fn().mockResolvedValue(undefined),
  pingDatabase: vi.fn().mockResolvedValue(true),
  closeDatabase: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@mms/mod-platform/backend/platform/repository/db/platformUserRepository", () => ({
  findPlatformUserRowById: vi.fn().mockImplementation(async (id: string) => {
    return mockUsers.find((u) => u.id === id) ?? null;
  }),
  findPlatformUserRowByEmail: vi.fn().mockImplementation(async (email: string) => {
    const norm = email.trim().toLowerCase();
    return mockUsers.find((u) => u.email.toLowerCase() === norm) ?? null;
  }),
  listPlatformUsers: vi.fn().mockImplementation(async () => [...mockUsers]),
  countPlatformUserRows: vi.fn().mockImplementation(async () => mockUsers.length),
  insertPlatformUser: vi.fn().mockImplementation(async (u: (typeof mockUsers)[number]) => {
    mockUsers.push({ ...u });
  }),
  deletePlatformUserRow: vi.fn().mockImplementation(async (id: string) => {
    const idx = mockUsers.findIndex((u) => u.id === id);
    if (idx < 0) return false;
    mockUsers.splice(idx, 1);
    return true;
  }),
  updatePlatformUserRow: vi
    .fn()
    .mockImplementation(async (id: string, patch: Partial<(typeof mockUsers)[number]>) => {
      const user = mockUsers.find((u) => u.id === id);
      if (!user) return null;
      Object.assign(user, patch);
      return { ...user };
    }),
}));

vi.mock("@mms/mod-platform/backend/platform/repository/db/platformActivityLogsRepository", () => ({
  insertPlatformActivityLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@mms/mod-platform/backend/platform/repository/db/platformSettingsRepository", () => ({
  getPlatformSettingsRow: vi.fn().mockResolvedValue({ id: "global" }),
}));

function extractCookies(res: {
  cookies?: Array<{ name: string; value: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of res.cookies ?? []) {
    if (c.value) out[c.name] = c.value;
  }
  return out;
}

describe("Platform temporary password mandatory first-login change", () => {
  let app: FastifyInstance;
  const superPassword = "SuperOperatorPass123!";

  beforeAll(async () => {
    process.env.JWT_SECRET = "test-platform-temp-pwd-secret-32chars!!";
    delete process.env.PLATFORM_REQUIRE_2FA;

    mockUsers.length = 0;
    mockUsers.push({
      id: "p-super-1",
      email: "owner@platform.mms.test",
      name: "Platform Owner",
      passwordHash: await hashPassword(superPassword),
      role: "super_user",
      permissions: {
        workspaces: true,
        onboard: true,
        settings: true,
        admins: true,
        system: true,
        contacts: true,
        messaging: true,
      },
      mustChangePassword: false,
      sessionVersion: 0,
      emailVerifiedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("forces password change on first login, blocks protected console APIs until changed, and unlocks full access after updating password", async () => {
    // 1. Super-user signs in to obtain operator session cookie + CSRF token
    const superLoginRes = await app.inject({
      method: "POST",
      url: "/api/platform/auth/login",
      headers: { origin: "http://localhost" },
      payload: {
        email: "owner@platform.mms.test",
        password: superPassword,
      },
    });
    expect(superLoginRes.statusCode).toBe(200);
    const superCookies = extractCookies(superLoginRes);
    const superCsrf = superCookies.csrf_token ?? "";

    // 2. Super-user creates a new Platform user with a Temporary Password
    const tempPassword = "TempPassword123!";
    const newPermanentPassword = "NewPermanentPass456!";
    const newAdminEmail = "new.operator@platform.mms.test";

    const createRes = await app.inject({
      method: "POST",
      url: "/api/platform/users",
      headers: {
        origin: "http://localhost",
        "x-csrf-token": superCsrf,
      },
      cookies: superCookies,
      payload: {
        name: "New Platform Operator",
        email: newAdminEmail,
        password: tempPassword,
        currentPassword: superPassword,
        permissions: {
          workspaces: true,
          onboard: false,
          settings: false,
          admins: true,
          system: false,
          contacts: false,
          messaging: false,
        },
      },
    });
    expect(createRes.statusCode).toBe(200);
    const createdAdmin = createRes.json().user as {
      id: string;
      email: string;
      mustChangePassword?: boolean;
    };
    expect(createdAdmin.email).toBe(newAdminEmail);
    expect(createdAdmin.mustChangePassword).toBe(true);

    // 3. New Platform user signs in with the temporary password -> receives requirePasswordChange
    const firstLoginRes = await app.inject({
      method: "POST",
      url: "/api/platform/auth/login",
      headers: { origin: "http://localhost" },
      payload: {
        email: newAdminEmail,
        password: tempPassword,
      },
    });
    expect(firstLoginRes.statusCode).toBe(200);
    const firstLoginBody = firstLoginRes.json() as {
      requirePasswordChange?: boolean;
      user: { id: string; mustChangePassword?: boolean };
    };
    expect(firstLoginBody.requirePasswordChange).toBe(true);
    expect(firstLoginBody.user.mustChangePassword).toBe(true);

    const tempSessionCookies = extractCookies(firstLoginRes);
    const tempCsrf = tempSessionCookies.csrf_token ?? "";

    // 4. GET /api/platform/auth/me exposes mustChangePassword: true for boot gate
    const meBeforeRes = await app.inject({
      method: "GET",
      url: "/api/platform/auth/me",
      cookies: tempSessionCookies,
    });
    expect(meBeforeRes.statusCode).toBe(200);
    expect(meBeforeRes.json().user.mustChangePassword).toBe(true);

    // 5. Protected Platform Console routes are blocked (403 password_change_required) before password change
    const blockedUsersRes = await app.inject({
      method: "GET",
      url: "/api/platform/users",
      cookies: tempSessionCookies,
    });
    expect(blockedUsersRes.statusCode).toBe(403);
    expect(blockedUsersRes.json()).toMatchObject({
      type: "password_change_required",
      requirePasswordChange: true,
    });

    // 6. User changes their temporary password via POST /api/platform/auth/change-password
    const changePasswordRes = await app.inject({
      method: "POST",
      url: "/api/platform/auth/change-password",
      headers: {
        origin: "http://localhost",
        "x-csrf-token": tempCsrf,
      },
      cookies: tempSessionCookies,
      payload: {
        currentPassword: tempPassword,
        newPassword: newPermanentPassword,
      },
    });
    expect(changePasswordRes.statusCode).toBe(200);
    const changePasswordBody = changePasswordRes.json() as {
      success: boolean;
      user?: { mustChangePassword?: boolean };
    };
    expect(changePasswordBody.success).toBe(true);
    expect(changePasswordBody.user?.mustChangePassword).toBe(false);

    // 7. Old temporary-password session cookie is revoked by sessionVersion bump
    const staleCookieRes = await app.inject({
      method: "GET",
      url: "/api/platform/users",
      cookies: tempSessionCookies,
    });
    expect(staleCookieRes.statusCode).toBe(401);

    // 8. Updated session cookie from change-password grants full console access
    const rotatedCookies = {
      ...tempSessionCookies,
      ...extractCookies(changePasswordRes),
    };
    const unlockedUsersRes = await app.inject({
      method: "GET",
      url: "/api/platform/users",
      cookies: rotatedCookies,
    });
    expect(unlockedUsersRes.statusCode).toBe(200);
    expect(Array.isArray(unlockedUsersRes.json().users)).toBe(true);

    // 9. Subsequent logins with the new password no longer require password change
    const secondLoginRes = await app.inject({
      method: "POST",
      url: "/api/platform/auth/login",
      headers: { origin: "http://localhost" },
      payload: {
        email: newAdminEmail,
        password: newPermanentPassword,
      },
    });
    expect(secondLoginRes.statusCode).toBe(200);
    expect(secondLoginRes.json().requirePasswordChange).toBe(undefined);
    expect(secondLoginRes.json().user.mustChangePassword).toBe(false);
  });
});
