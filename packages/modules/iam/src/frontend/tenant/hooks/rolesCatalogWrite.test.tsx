import { describe, expect, it, vi, beforeEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { cloneDefaultWorkspaceRoles, type WorkspaceRole } from "@mms/contracts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { mockSaveRoles, mockUpdateSettingsAsync, mockNotify } = vi.hoisted(() => ({
  mockSaveRoles: vi.fn(async () => undefined),
  mockUpdateSettingsAsync: vi.fn(async () => undefined),
  mockNotify: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@mms/fe-core/notify", () => ({ notify: mockNotify }));

vi.mock("../host/useWorkspaceRoles", () => ({
  useWorkspaceRoles: () => cloneDefaultWorkspaceRoles(),
}));

vi.mock("../host/useUsersConfig", () => ({
  useUsersConfig: () => ({
    settings: { requireEmailVerification: true, defaultViewLayout: "list" },
    // The generic settings updater strips `workspaceRoles`; the catalog must never use it.
    updateSettingsAsync: mockUpdateSettingsAsync,
  }),
}));

vi.mock("../host/useUserWorkspaceRolesMutation", () => ({
  useUserWorkspaceRolesMutation: () => mockSaveRoles,
}));

vi.mock("../host/useGlobalSettings", () => ({
  useGlobalSettings: () => ({ enabledModules: [] }),
}));

vi.mock("../host/usePermissions", () => ({
  usePermissions: () => ({
    isAdmin: true,
    isSuperAdmin: true,
    canManageRole: () => true,
    canAccessRolesAndPermissions: true,
  }),
}));

import { useRolesPermissionsController } from "./useRolesPermissionsController";
import { useCreateWorkspaceRole } from "./useCreateWorkspaceRole";

describe("roles catalog writes", () => {
  beforeEach(() => {
    mockSaveRoles.mockClear();
    mockUpdateSettingsAsync.mockClear();
    mockNotify.error.mockClear();
    mockNotify.success.mockClear();
  });

  it("saves a created role through the workspace-roles writer, not the stripping settings updater", async () => {
    let controller: ReturnType<typeof useRolesPermissionsController> | null = null;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    function Probe() {
      controller = useRolesPermissionsController();
      return null;
    }

    await act(async () => {
      root.render(React.createElement(Probe));
    });

    const role: WorkspaceRole = {
      id: "role_custom_1",
      labelKey: "users.role.custom",
      descriptionKey: "users.role.customDesc",
      customLabel: "E2E Role",
      customDescription: "",
      permissions: { students: ["read"] },
      isSystem: false,
      badgeVariant: "primary",
    };

    await act(async () => {
      await controller!.handleSave(role);
    });

    expect(mockSaveRoles).toHaveBeenCalledTimes(1);
    const [saved] = mockSaveRoles.mock.calls[0] as unknown as [WorkspaceRole[]];
    expect(saved.some((row) => row.id === "role_custom_1")).toBe(true);
    // Regression: routing catalog writes through `updateSettingsAsync` dropped
    // `workspaceRoles`, so the created role never reached the server.
    expect(mockUpdateSettingsAsync).not.toHaveBeenCalled();

    await act(async () => {
      root.unmount();
    });
    host.remove();
  });

  it("saves through the catalog writer from the create-role hook too", async () => {
    let creator: ReturnType<typeof useCreateWorkspaceRole> | null = null;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    function Probe() {
      creator = useCreateWorkspaceRole();
      return null;
    }

    await act(async () => {
      root.render(React.createElement(Probe));
    });

    await act(async () => {
      await creator!.createRole({
        id: "role_custom_2",
        labelKey: "users.role.custom",
        descriptionKey: "users.role.customDesc",
        customLabel: "Second Role",
        customDescription: "",
        permissions: { students: ["read"] },
        isSystem: false,
        badgeVariant: "primary",
      });
    });

    expect(mockSaveRoles).toHaveBeenCalledTimes(1);
    expect(mockUpdateSettingsAsync).not.toHaveBeenCalled();

    await act(async () => {
      root.unmount();
    });
    host.remove();
  });
});
