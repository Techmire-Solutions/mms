import { describe, expect, it, vi, beforeEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { UsersRowActions } from "./UsersRowActions";
import { normalizeWorkspaceUser } from "@mms/contracts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mockActor = { id: "actor-1", role: "admin" };

vi.mock("@mms/fe-core/auth/AuthContext", () => ({
  useOptionalAuth: () => ({
    user: mockActor,
  }),
}));

async function openMenu(container: HTMLElement): Promise<HTMLElement[]> {
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
  if (!trigger) throw new Error("row actions trigger not found");
  await act(async () => {
    trigger.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    trigger.click();
  });
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
}

describe("UsersRowActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockActor = { id: "actor-1", role: "admin" };
  });

  const baseUser = normalizeWorkspaceUser({
    id: "u-target",
    name: "Target User",
    email: "target@example.com",
    role: "teacher",
    status: "active",
  });

  it("offers view/edit/reset/delete in one menu for a manageable target user", async () => {
    const onView = vi.fn();
    const onEdit = vi.fn();
    const onResetPassword = vi.fn();
    const onDelete = vi.fn();
    const onRestore = vi.fn();

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <UsersRowActions
          user={baseUser}
          canWrite={true}
          canDelete={true}
          showDeleted={false}
          onView={onView}
          onEdit={onEdit}
          onDelete={onDelete}
          onRestore={onRestore}
          onResetPassword={onResetPassword}
        />,
      );
    });

    // One trigger, no inline icon row.
    expect(container.querySelectorAll("button")).toHaveLength(1);
    const items = await openMenu(container);
    expect(items).toHaveLength(4);

    await act(async () => items[0].click());
    expect(onView).toHaveBeenCalledWith(baseUser);
    expect(onEdit).not.toHaveBeenCalled();
    expect(onResetPassword).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("hides edit, password reset, and delete actions for super admin when actor is standard admin", async () => {
    mockActor = { id: "actor-admin", role: "admin" };
    const superAdminUser = normalizeWorkspaceUser({
      id: "u-super",
      name: "Super Admin User",
      email: "super@example.com",
      role: "super_admin",
      status: "active",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <UsersRowActions
          user={superAdminUser}
          canWrite={true}
          canDelete={true}
          showDeleted={false}
          onView={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onResetPassword={vi.fn()}
        />,
      );
    });

    const items = await openMenu(container);
    expect(items).toHaveLength(1); // View only

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it.each([
    [1, "edit"],
    [2, "reset-password"],
    [3, "delete"],
  ] as const)("runs menu item %s (%s) on a fresh menu", async (index, command) => {
    const onEdit = vi.fn();
    const onResetPassword = vi.fn();
    const onDelete = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <UsersRowActions
          user={baseUser}
          canWrite={true}
          canDelete={true}
          showDeleted={false}
          onView={vi.fn()}
          onEdit={onEdit}
          onDelete={onDelete}
          onRestore={vi.fn()}
          onResetPassword={onResetPassword}
        />,
      );
    });

    const items = await openMenu(container);
    await act(async () => items[index].click());

    if (command === "edit") expect(onEdit).toHaveBeenCalledWith(baseUser);
    if (command === "reset-password") expect(onResetPassword).toHaveBeenCalledWith(baseUser);
    if (command === "delete") expect(onDelete).toHaveBeenCalledWith("u-target");

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("hides delete and reset-password actions when viewing own account (self-protection)", async () => {
    mockActor = { id: "u-self", role: "super_admin" };
    const selfUser = normalizeWorkspaceUser({
      id: "u-self",
      name: "Self User",
      email: "self@example.com",
      role: "admin",
      status: "active",
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <UsersRowActions
          user={selfUser}
          canWrite={true}
          canDelete={true}
          showDeleted={false}
          onView={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onResetPassword={vi.fn()}
        />,
      );
    });

    const items = await openMenu(container);
    expect(items).toHaveLength(2); // View + Edit

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("offers restore (not delete) in trash and triggers onRestore", async () => {
    const onRestore = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <UsersRowActions
          user={baseUser}
          canWrite={true}
          canDelete={true}
          showDeleted={true}
          onView={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onRestore={onRestore}
          onResetPassword={vi.fn()}
        />,
      );
    });

    const items = await openMenu(container);
    expect(items).toHaveLength(2); // View + Restore
    await act(async () => items[1].click());
    expect(onRestore).toHaveBeenCalledWith("u-target");

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("omits View when the card already exposes it", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <UsersRowActions
          user={baseUser}
          canWrite={true}
          canDelete={true}
          showDeleted={false}
          hideViewItem
          onView={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
          onResetPassword={vi.fn()}
        />,
      );
    });

    const items = await openMenu(container);
    expect(items).toHaveLength(3); // Edit + Reset + Delete

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });
});
