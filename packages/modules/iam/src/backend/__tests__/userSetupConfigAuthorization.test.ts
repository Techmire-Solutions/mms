import { beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeWorkspaceRoles, type User } from "@mms/contracts";
import { canWriteUserPreferences } from "../tenant/routes/userSetupConfigAuthorization.js";

vi.mock("@mms/be-core/rbac", () => ({
  userHasPermission: vi.fn(),
}));
vi.mock("../tenant/services/userPreferencesService.js", () => ({
  loadUserModulePreferences: vi.fn(),
}));

import { userHasPermission } from "@mms/be-core/rbac";
import { loadUserModulePreferences } from "../tenant/services/userPreferencesService.js";

const hasPermission = vi.mocked(userHasPermission);
const loadPreferences = vi.mocked(loadUserModulePreferences);

const actor = (role: string): User => ({ role }) as User;

describe("canWriteUserPreferences", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies when the actor lacks settings.global.write", async () => {
    hasPermission.mockReturnValue(false);
    await expect(canWriteUserPreferences(actor("settings_manager"), {})).resolves.toBe(false);
  });

  it("allows a save that touches neither guarded policy field", async () => {
    hasPermission.mockReturnValue(true);
    await expect(
      canWriteUserPreferences(actor("settings_manager"), { defaultViewLayout: "cards" }),
    ).resolves.toBe(true);
    expect(loadPreferences).not.toHaveBeenCalled();
  });

  it("allows admin/super_admin to change workspaceRoles", async () => {
    hasPermission.mockReturnValue(true);
    await expect(
      canWriteUserPreferences(actor("admin"), { workspaceRoles: [{ id: "x" }] }),
    ).resolves.toBe(true);
    expect(loadPreferences).not.toHaveBeenCalled();
  });

  it("denies a non-admin whose workspaceRoles differ from the persisted catalog", async () => {
    hasPermission.mockReturnValue(true);
    const current =
      normalizeWorkspaceRoles([
        { id: "admin", name: "Admin", permissions: { users: ["read"] } },
        { id: "teacher", name: "Teacher", permissions: { users: ["read"] } },
      ]) ?? [];
    loadPreferences.mockResolvedValue({ workspaceRoles: current } as never);

    await expect(
      canWriteUserPreferences(actor("settings_manager"), {
        workspaceRoles: [
          { id: "settings_manager", name: "Settings Manager", permissions: { users: ["manage"] } },
        ],
      }),
    ).resolves.toBe(false);
  });

  it("allows a non-admin whose workspaceRoles are unchanged", async () => {
    hasPermission.mockReturnValue(true);
    const current =
      normalizeWorkspaceRoles([
        { id: "admin", name: "Admin", permissions: { users: ["read"] } },
        { id: "teacher", name: "Teacher", permissions: { users: ["read"] } },
      ]) ?? [];
    loadPreferences.mockResolvedValue({ workspaceRoles: current } as never);

    await expect(
      canWriteUserPreferences(actor("settings_manager"), { workspaceRoles: current }),
    ).resolves.toBe(true);
  });

  it("canonicalizes reordered roles and permission arrays for unchanged non-admin saves", async () => {
    hasPermission.mockReturnValue(true);
    const current =
      normalizeWorkspaceRoles([
        { id: "admin", name: "Admin", permissions: { users: ["delete", "read"] } },
        { id: "teacher", name: "Teacher", permissions: { users: ["read"] } },
      ]) ?? [];
    loadPreferences.mockResolvedValue({ workspaceRoles: current } as never);

    await expect(
      canWriteUserPreferences(actor("settings_manager"), {
        workspaceRoles: [
          { id: "teacher", name: "Teacher", permissions: { users: ["read"] } },
          { id: "admin", name: "Admin", permissions: { users: ["read", "delete"] } },
        ],
      }),
    ).resolves.toBe(true);
  });

  it("denies non-admin attempts to include or alter super_admin permissions", async () => {
    hasPermission.mockReturnValue(true);
    const current =
      normalizeWorkspaceRoles([{ id: "admin", name: "Admin", permissions: { users: ["read"] } }]) ??
      [];
    loadPreferences.mockResolvedValue({ workspaceRoles: current } as never);

    await expect(
      canWriteUserPreferences(actor("settings_manager"), {
        workspaceRoles: [
          { id: "super_admin", name: "Super Admin", permissions: {} },
          { id: "admin", name: "Admin", permissions: { users: ["read"] } },
        ],
      }),
    ).resolves.toBe(false);
  });

  it("denies a non-admin who weakens the email-verification login policy", async () => {
    hasPermission.mockReturnValue(true);
    loadPreferences.mockResolvedValue({ requireEmailVerification: true } as never);

    await expect(
      canWriteUserPreferences(actor("settings_manager"), { requireEmailVerification: false }),
    ).resolves.toBe(false);
  });

  it("allows a non-admin to re-save the unchanged verification policy", async () => {
    hasPermission.mockReturnValue(true);
    loadPreferences.mockResolvedValue({ requireEmailVerification: true } as never);

    await expect(
      canWriteUserPreferences(actor("settings_manager"), { requireEmailVerification: true }),
    ).resolves.toBe(true);
  });

  it("treats the default verification policy as the baseline when nothing is stored yet", async () => {
    hasPermission.mockReturnValue(true);
    loadPreferences.mockResolvedValue(null);

    // Default is `true`: a non-admin may echo it, but not disable it.
    await expect(
      canWriteUserPreferences(actor("settings_manager"), { requireEmailVerification: true }),
    ).resolves.toBe(true);
    await expect(
      canWriteUserPreferences(actor("settings_manager"), { requireEmailVerification: false }),
    ).resolves.toBe(false);
  });

  it("lets an admin change the verification policy", async () => {
    hasPermission.mockReturnValue(true);
    await expect(
      canWriteUserPreferences(actor("admin"), { requireEmailVerification: false }),
    ).resolves.toBe(true);
    expect(loadPreferences).not.toHaveBeenCalled();
  });
});
