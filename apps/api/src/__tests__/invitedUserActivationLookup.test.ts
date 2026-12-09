import { describe, expect, it, vi } from "vitest";

/**
 * Regression: an invited user is created with status `inactive` so the sign-in
 * gate refuses the placeholder password. The activation link sends the user to
 * `/forgot-password?activate=1`, which requests a 6-digit code — but the code
 * request resolved accounts through the sign-in lookup, which filters out every
 * non-`active` row. The result: the welcome email arrives, the UI advances to the
 * code step, and no code is ever sent.
 *
 * 2026-12-09 report: “system send his authentication mail but it is not sending
 * 6 digit code to his email address”.
 */
const mocks = vi.hoisted(() => ({
  findTenantUserByLoginEmail: vi.fn(),
  getHydratedUsers: vi.fn(),
}));

vi.mock("@mms/mod-iam/backend/tenant/repository", () => ({
  findTenantUserByLoginEmail: mocks.findTenantUserByLoginEmail,
  findTenantUserRowById: vi.fn(),
  insertTenantUserRow: vi.fn(),
}));

vi.mock("@mms/mod-contacts/backend/services", () => ({
  getContactById: vi.fn().mockResolvedValue(null),
}));

vi.mock("../globalSettingsService.js", () => ({
  assertPasswordMeetsPolicy: vi.fn(),
  loadGlobalSettings: vi.fn(),
}));

vi.mock("../rbacService.js", () => ({
  invalidateTenantRbac: vi.fn(),
}));

vi.mock("../services/auth/passwordService.js", () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  DUMMY_PASSWORD_HASH: "dummy",
}));

vi.mock("../services/auth/userServiceList.js", () => ({
  getHydratedUsers: mocks.getHydratedUsers,
  getWorkspaceUserRow: vi.fn(),
}));

import { findPasswordResetAccount, resolveLoginAccount } from "../services/auth/userServiceAuth.js";

const invitedRow = {
  id: "u-invited",
  email: "invited@mms.local",
  loginEmail: "invited@mms.local",
  name: "Invited User",
  role: "teacher",
  status: "inactive",
  passwordHash: "placeholder",
  workspaceSubdomain: "demo",
  createdAt: "2026-12-09T00:00:00.000Z",
  deletedAt: null,
};

describe("invited user activation lookup", () => {
  it("reaches an invited (inactive) account for the password-reset/activation flow", async () => {
    mocks.findTenantUserByLoginEmail.mockResolvedValue(invitedRow);
    mocks.getHydratedUsers.mockResolvedValue([invitedRow]);

    const account = await resolveLoginAccount("invited@mms.local", "demo", {
      allowInvited: true,
    });

    expect(account.user?.id).toBe("u-invited");
    expect(account.blocked).toBe(false);
  });

  it("still refuses an invited account for sign-in", async () => {
    mocks.findTenantUserByLoginEmail.mockResolvedValue(invitedRow);
    mocks.getHydratedUsers.mockResolvedValue([invitedRow]);

    const account = await resolveLoginAccount("invited@mms.local", "demo");

    expect(account.user).toBeUndefined();
    expect(account.blocked).toBe(true);
  });

  it("exposes the invited account through the lookup the reset request uses", async () => {
    mocks.findTenantUserByLoginEmail.mockResolvedValue(invitedRow);
    mocks.getHydratedUsers.mockResolvedValue([invitedRow]);

    await expect(findPasswordResetAccount("invited@mms.local", "demo")).resolves.toMatchObject({
      id: "u-invited",
    });
  });

  it("never reaches a suspended account, even for activation", async () => {
    const suspended = { ...invitedRow, status: "suspended" };
    mocks.findTenantUserByLoginEmail.mockResolvedValue(suspended);
    mocks.getHydratedUsers.mockResolvedValue([suspended]);

    const account = await resolveLoginAccount("invited@mms.local", "demo", {
      allowInvited: true,
    });

    expect(account.user).toBeUndefined();
    expect(account.blocked).toBe(true);
  });

  it("never reaches an account whose temporary role has expired, even for activation", async () => {
    // The reset flow signs the user in, so widening `inactive` must not also widen
    // the expiry gate (the row's status is `active`; only the role has lapsed).
    const expiredRole = { ...invitedRow, status: "active", roleExpiry: "2020-01-01T00:00:00.000Z" };
    mocks.findTenantUserByLoginEmail.mockResolvedValue(expiredRole);
    mocks.getHydratedUsers.mockResolvedValue([expiredRole]);

    const account = await resolveLoginAccount("invited@mms.local", "demo", {
      allowInvited: true,
    });

    expect(account.user).toBeUndefined();
    expect(account.blocked).toBe(true);
    await expect(findPasswordResetAccount("invited@mms.local", "demo")).resolves.toBeUndefined();
  });

  it("never reaches a deleted account, even for activation", async () => {
    const deleted = { ...invitedRow, deletedAt: "2026-12-01T00:00:00.000Z" };
    mocks.findTenantUserByLoginEmail.mockResolvedValue(deleted);
    mocks.getHydratedUsers.mockResolvedValue([deleted]);

    const account = await resolveLoginAccount("invited@mms.local", "demo", {
      allowInvited: true,
    });

    expect(account.user).toBeUndefined();
    expect(account.blocked).toBe(true);
    await expect(findPasswordResetAccount("invited@mms.local", "demo")).resolves.toBeUndefined();
  });
});
