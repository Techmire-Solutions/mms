import { describe, expect, it, vi, beforeEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { UserDetail } from "./UserDetail";
import { normalizeWorkspaceUser } from "@mms/contracts";
import { notify } from "@mms/fe-core/notify";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockMutateAsync = vi.fn();

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

let mockCanManageUser = () => true;
let mockCan: (perm: string) => boolean = () => true;
let lastSectionsProps: { canMessage?: boolean } | null = null;

vi.mock("../host/usePermissions", () => ({
  usePermissions: () => ({
    canManageUser: (...args: unknown[]) => mockCanManageUser(...(args as [])),
    can: (perm: string) => mockCan(perm),
    role: "admin",
  }),
}));

vi.mock("../host/useGlobalSettings", () => ({
  useGlobalSettings: () => ({
    dateFormat: "YYYY-MM-DD",
    enabledModules: ["users"],
  }),
}));

vi.mock("../host/useWorkspaceRoles", () => ({
  useWorkspaceRoles: () => [{ id: "admin", name: "Admin", permissions: {} }],
}));

vi.mock("../host/useUsersContractVerifyEmail", () => ({
  useUsersContractVerifyEmail: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@mms/fe-core/components/DetailDrawerShell", () => {
  // Mirrors the real shell's derived `archived` contract so this spec keeps
  // asserting the same banner/action testids it always did.
  const DetailDrawerShell = ({
    title,
    subtitle,
    headerActions,
    headerExtra,
    archived,
    children,
  }: {
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    headerActions?: React.ReactNode;
    headerExtra?: React.ReactNode;
    archived?: {
      deletedAt?: unknown;
      canRestore?: boolean;
      canEdit?: boolean;
      onRestore?: () => void;
      onEdit?: () => void;
    };
    children?: React.ReactNode;
  }) => {
    const isArchived = Boolean(archived?.deletedAt);
    return (
      <div data-testid="detail-drawer">
        <h2>{title}</h2>
        <h3>{subtitle}</h3>
        <div data-testid="header-actions">
          {headerActions}
          {archived ? (
            <div data-testid="restore-edit-actions">
              {isArchived && archived.canRestore !== false && archived.onRestore ? (
                <button data-testid="restore-btn" onClick={archived.onRestore}>
                  Restore
                </button>
              ) : null}
              {!isArchived && archived.canEdit !== false && archived.onEdit ? (
                <button data-testid="edit-btn" onClick={archived.onEdit}>
                  Edit
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        <div data-testid="header-extra">
          {headerExtra ??
            (isArchived ? (
              <div data-testid="archived-banner">
                Archived at: {archived!.deletedAt as React.ReactNode}
              </div>
            ) : null)}
        </div>
        {children}
      </div>
    );
  };
  return { DetailDrawerShell };
});

vi.mock("@mms/fe-core/components/DetailDrawerArchiveChrome", () => ({
  DetailDrawerArchivedBanner: ({ deletedAt }: { deletedAt?: React.ReactNode }) => (
    <div data-testid="archived-banner">Archived at: {deletedAt}</div>
  ),
  DetailDrawerRestoreOrEditAction: ({
    isArchived,
    canRestore,
    canEdit,
    onRestore,
    onEdit,
  }: {
    isArchived?: boolean;
    canRestore?: boolean;
    canEdit?: boolean;
    onRestore?: () => void;
    onEdit?: () => void;
  }) => (
    <div data-testid="restore-edit-actions">
      {isArchived && canRestore !== false && onRestore && (
        <button data-testid="restore-btn" onClick={onRestore}>
          Restore
        </button>
      )}
      {!isArchived && canEdit !== false && onEdit && (
        <button data-testid="edit-btn" onClick={onEdit}>
          Edit
        </button>
      )}
    </div>
  ),
}));

vi.mock("./UserBadges", () => ({
  UserRoleBadge: ({ roleId }: { roleId?: React.ReactNode }) => (
    <span data-testid="role-badge">{roleId}</span>
  ),
  UserStatusBadge: ({ status }: { status?: React.ReactNode }) => (
    <span data-testid="status-badge">{status}</span>
  ),
}));

vi.mock("./UserDetailSections", () => ({
  UserDetailSections: ({
    onVerifyEmail,
    canMessage,
  }: {
    onVerifyEmail?: () => void;
    canMessage?: boolean;
  }) => {
    lastSectionsProps = { canMessage };
    return (
      <div data-testid="user-detail-sections">
        <button data-testid="verify-email-btn" onClick={onVerifyEmail}>
          Verify Email
        </button>
      </div>
    );
  },
}));

describe("UserDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCanManageUser = () => true;
    mockCan = () => true;
    lastSectionsProps = null;
  });

  it("renders active user information and edit action", () => {
    const user = normalizeWorkspaceUser({
      id: "u1",
      name: "Active User",
      email: "active@test.com",
      role: "admin",
      status: "active",
    });
    const onEdit = vi.fn();
    const onClose = vi.fn();

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(<UserDetail user={user} onClose={onClose} onEdit={onEdit} />);
    });

    expect(container.textContent).toContain("Active User");
    expect(container.textContent).toContain("active@test.com");
    expect(container.querySelector('[data-testid="archived-banner"]')).toBeNull();

    const editBtn = container.querySelector('[data-testid="edit-btn"]');
    expect(editBtn).not.toBeNull();
    act(() => {
      editBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onEdit).toHaveBeenCalledWith(user);

    act(() => {
      root.unmount();
    });
  });

  it("renders archived user banner and restore action", () => {
    const user = normalizeWorkspaceUser({
      id: "u2",
      name: "Archived User",
      email: "archived@test.com",
      role: "admin",
      status: "suspended",
      deletedAt: "2026-09-01T12:00:00Z",
    });
    const onRestore = vi.fn();
    const onClose = vi.fn();

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(
        <UserDetail user={user} onClose={onClose} canDelete={true} onRestore={onRestore} />,
      );
    });

    expect(container.querySelector('[data-testid="archived-banner"]')).not.toBeNull();
    const restoreBtn = container.querySelector('[data-testid="restore-btn"]');
    expect(restoreBtn).not.toBeNull();
    act(() => {
      restoreBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onRestore).toHaveBeenCalledWith("u2");

    act(() => {
      root.unmount();
    });
  });

  it("handles email verification mutation and displays success notification", async () => {
    const user = normalizeWorkspaceUser({
      id: "u3",
      name: "Email User",
      email: "email@test.com",
      role: "admin",
      status: "active",
    });
    mockMutateAsync.mockResolvedValueOnce({ status: 200, body: { success: true } });

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(<UserDetail user={user} onClose={vi.fn()} />);
    });

    const verifyBtn = container.querySelector('[data-testid="verify-email-btn"]');
    await act(async () => {
      verifyBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(mockMutateAsync).toHaveBeenCalledWith({
      params: { id: "u3" },
      body: {},
    });
    expect(notify.success).toHaveBeenCalled();

    // Non-200 envelope must trigger notify.error, never false-positive notify.success.
    mockMutateAsync.mockResolvedValueOnce({
      status: 500,
      body: { message: "Verify failed" },
    });
    await act(async () => {
      verifyBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(notify.error).toHaveBeenCalledWith("Verify failed");

    act(() => {
      root.unmount();
    });
  });

  it("gates canMessage by messaging.write permission and hides edit/restore for super_admin or missing users.manage", () => {
    mockCan = (perm) => perm !== "messaging.write" && perm !== "users.manage";
    const adminUser = normalizeWorkspaceUser({
      id: "u-admin",
      name: "Admin User",
      email: "admin@test.com",
      role: "admin",
      status: "active",
    });
    const superUser = normalizeWorkspaceUser({
      id: "u-super",
      name: "Super User",
      email: "super@test.com",
      role: "super_admin",
      status: "suspended",
      deletedAt: "2026-09-01T12:00:00Z",
    });

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(
        <UserDetail
          user={adminUser}
          onClose={vi.fn()}
          onEdit={vi.fn()}
          canDelete
          onRestore={vi.fn()}
        />,
      );
    });
    expect(lastSectionsProps?.canMessage).toBe(false);
    expect(container.querySelector('[data-testid="edit-btn"]')).toBeNull();

    mockCan = () => true;
    act(() => {
      root.render(
        <UserDetail
          user={superUser}
          onClose={vi.fn()}
          onEdit={vi.fn()}
          canDelete
          onRestore={vi.fn()}
        />,
      );
    });
    expect(container.querySelector('[data-testid="edit-btn"]')).toBeNull();
    expect(container.querySelector('[data-testid="restore-btn"]')).toBeNull();

    act(() => {
      root.unmount();
    });
  });
});
