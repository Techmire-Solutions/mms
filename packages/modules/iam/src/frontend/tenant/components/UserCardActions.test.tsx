import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { SystemUser } from "@mms/contracts";
import { UserCardActions } from "./UserCardActions";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string>) => {
      if (params?.name) return `${key}:${params.name}`;
      return key;
    },
  }),
}));

const mockUser: SystemUser = {
  id: "usr-1",
  name: "Admin User",
  email: "admin@madrasa.com",
  phone: "+1234567890",
  role: "admin",
  status: "active",
  lastLogin: "2024-01-01T00:00:00Z",
  createdDate: "2024-01-01T00:00:00Z",
  twoFactorEnabled: false,
  failedLoginAttempts: 0,
  activeSessions: 1,
  avatarInitials: "AU",
};

describe("UserCardActions Component", () => {
  it("renders the card View control plus one 3-dot actions menu", () => {
    const html = renderToStaticMarkup(
      <UserCardActions
        user={mockUser}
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

    expect(html).toContain("users.actionViewShort");
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("common.actionsFor");
    // Commands live in the menu, not as an inline icon row.
    expect(html).not.toContain("users.actionEdit:Admin User");
    expect(html).not.toContain("users.actionResetPassword:Admin User");
  });

  it("keeps the same actions menu for archived users", () => {
    const html = renderToStaticMarkup(
      <UserCardActions
        user={mockUser}
        canWrite={true}
        canDelete={true}
        showDeleted={true}
        onView={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onRestore={vi.fn()}
        onResetPassword={vi.fn()}
      />,
    );

    expect(html).toContain('aria-haspopup="menu"');
    expect(html).not.toContain("users.actionEdit:Admin User");
  });
});
