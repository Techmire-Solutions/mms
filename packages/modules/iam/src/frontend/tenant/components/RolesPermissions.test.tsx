import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RolesPermissions } from "./RolesPermissions";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let mockControllerState = {
  t: (k: string) => k,
  saving: false,
  isAdmin: true,
  isSuperAdmin: true,
  canManageDisplayRole: true,
  visibleModules: [],
  roles: [
    {
      id: "teacher",
      labelKey: "roles.teacher",
      descriptionKey: "roles.teacherDesc",
      isSystem: true,
      badgeVariant: "primary",
      permissions: {},
    },
  ],
  editing: null,
  requestSelectRole: vi.fn(),
  requestEditRole: vi.fn(),
  closeRoleForm: vi.fn(),
  pendingMatrixLeave: null,
  clearPendingMatrixLeave: vi.fn(),
  confirmPendingMatrixLeave: vi.fn(),
  displayRole: {
    id: "teacher",
    labelKey: "roles.teacher",
    descriptionKey: "roles.teacherDesc",
    isSystem: true,
    badgeVariant: "primary",
    permissions: {},
  },
  permDraft: { users: ["read"] },
  permDirty: true,
  togglePermDraft: vi.fn(),
  selectAllDraft: vi.fn(),
  clearAllDraft: vi.fn(),
  resetPermDraft: vi.fn(),
  handleSave: vi.fn(),
  savePermissionDraft: vi.fn(),
  editTitle: "Edit Role",
};

let lastSidebarProps: { isAdmin: boolean } | null = null;
let lastMatrixProps: { readOnly: boolean } | null = null;

vi.mock("../hooks/useRolesPermissionsController", () => ({
  useRolesPermissionsController: () => mockControllerState,
}));

vi.mock("./RolesListSidebar", () => ({
  RolesListSidebar: ({ isAdmin }: { isAdmin: boolean }) => {
    lastSidebarProps = { isAdmin };
    return <div data-testid="roles-sidebar" />;
  },
}));

vi.mock("./PermissionMatrix", () => ({
  PermissionMatrix: ({ readOnly }: { readOnly: boolean }) => {
    lastMatrixProps = { readOnly };
    return <div data-testid="permission-matrix" />;
  },
}));

vi.mock("./RoleFormModal", () => ({
  RoleFormModal: () => <div data-testid="role-form-modal" />,
}));

vi.mock("@mms/fe-core/components/ConfirmAlertDialog", () => ({
  ConfirmAlertDialog: () => null,
}));

describe("RolesPermissions", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mockControllerState = {
      ...mockControllerState,
      permDirty: true,
      saving: false,
      savePermissionDraft: vi.fn(),
      resetPermDraft: vi.fn(),
    };
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("hides save/reset buttons and RoleFormModal and locks matrix when readOnly=true", () => {
    const onDirtyChange = vi.fn();
    act(() => {
      root.render(<RolesPermissions readOnly onDirtyChange={onDirtyChange} />);
    });

    expect(lastSidebarProps?.isAdmin).toBe(false);
    expect(lastMatrixProps?.readOnly).toBe(true);
    expect(container.querySelector('[data-testid="role-form-modal"]')).toBeNull();
    expect(container.textContent).not.toContain("users.permissions.savePermissions");
    expect(onDirtyChange).toHaveBeenCalledWith(false);
  });

  it("wires save and reset actions when editable and permDirty=true", () => {
    const onDirtyChange = vi.fn();
    act(() => {
      root.render(<RolesPermissions readOnly={false} onDirtyChange={onDirtyChange} />);
    });

    expect(lastSidebarProps?.isAdmin).toBe(true);
    expect(lastMatrixProps?.readOnly).toBe(false);
    expect(container.querySelector('[data-testid="role-form-modal"]')).not.toBeNull();
    expect(onDirtyChange).toHaveBeenCalledWith(true);

    const buttons = Array.from(container.querySelectorAll("button"));
    const saveBtn = buttons.find((b) =>
      b.textContent?.includes("users.permissions.savePermissions"),
    );
    const resetBtn = buttons.find((b) =>
      b.textContent?.includes("users.permissions.resetPermissions"),
    );
    act(() => {
      saveBtn?.click();
      resetBtn?.click();
    });

    expect(mockControllerState.savePermissionDraft).toHaveBeenCalledTimes(1);
    expect(mockControllerState.resetPermDraft).toHaveBeenCalledTimes(1);
  });
});
