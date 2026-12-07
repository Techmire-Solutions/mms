import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function renderOpenMenu(ui: React.ReactElement): Promise<string> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(ui));
  const text = document.body.textContent ?? "";
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  return text;
}
import { PlatformAdminActionButtons } from "@/platform/features/users/components/admin/PlatformAdminActionButtons";
import type { PlatformUserProfile } from "@mms/contracts";
import {
  DEFAULT_PLATFORM_ADMIN_PERMISSIONS,
  FULL_PLATFORM_ADMIN_PERMISSIONS,
} from "@mms/contracts";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

let mockIsSuperUser = true;
vi.mock("@/platform/hooks/usePlatformPermissions", () => ({
  usePlatformPermissions: () => ({ isSuperUser: mockIsSuperUser }),
}));

const mockAdminUser: PlatformUserProfile = {
  id: "admin-1",
  name: "Standard Admin",
  email: "admin@example.com",
  role: "admin",
  permissions: DEFAULT_PLATFORM_ADMIN_PERMISSIONS,
  disabledAt: null,
  createdAt: "2025-01-01T00:00:00Z",
};

const mockSuperUser: PlatformUserProfile = {
  id: "super-1",
  name: "Super User",
  email: "super@example.com",
  role: "super_user",
  permissions: FULL_PLATFORM_ADMIN_PERMISSIONS,
  disabledAt: null,
  createdAt: "2025-01-01T00:00:00Z",
  emailVerifiedAt: "2025-01-02T00:00:00Z",
};

describe("PlatformAdminActionButtons Component", () => {
  it("renders one 3-dot trigger with the operator name", () => {
    mockIsSuperUser = true;
    const html = renderToStaticMarkup(
      <PlatformAdminActionButtons
        admin={mockAdminUser}
        onEditAccess={vi.fn()}
        onToggleStatus={vi.fn()}
        onDelete={vi.fn()}
        onVerifyEmail={vi.fn()}
      />,
    );

    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-label="common.actionsFor"');
    // Closed menu: no inline management buttons in the action cell.
    expect(html).not.toContain("platform.editAdminAccess");
    expect(html).not.toContain("platform.deleteAdmin");
  });

  it("shows verify, edit, status, and delete items to a super-user", async () => {
    mockIsSuperUser = true;
    const html = await renderOpenMenu(
      <PlatformAdminActionButtons
        open
        admin={mockAdminUser}
        onEditAccess={vi.fn()}
        onToggleStatus={vi.fn()}
        onDelete={vi.fn()}
        onVerifyEmail={vi.fn()}
      />,
    );

    expect(html).toContain("users.actionVerifyEmail");
    expect(html).toContain("platform.editAdminAccess");
    expect(html).toContain("platform.disableAdmin");
    expect(html).toContain("platform.deleteAdmin");
  });

  it("hides management actions from a non-super-user operator (verify email only)", async () => {
    mockIsSuperUser = false;
    const html = await renderOpenMenu(
      <PlatformAdminActionButtons
        open
        admin={mockAdminUser}
        onEditAccess={vi.fn()}
        onToggleStatus={vi.fn()}
        onDelete={vi.fn()}
        onVerifyEmail={vi.fn()}
      />,
    );

    expect(html).toContain("users.actionVerifyEmail");
    expect(html).not.toContain("platform.editAdminAccess");
    expect(html).not.toContain("platform.disableAdmin");
    expect(html).not.toContain("platform.deleteAdmin");
  });

  it("returns null for super_user role to protect super admin account", () => {
    mockIsSuperUser = true;
    const html = renderToStaticMarkup(
      <PlatformAdminActionButtons
        admin={mockSuperUser}
        onEditAccess={vi.fn()}
        onToggleStatus={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(html).toBe("");
  });
});
