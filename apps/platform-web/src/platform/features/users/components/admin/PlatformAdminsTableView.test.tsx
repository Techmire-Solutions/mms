import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DEFAULT_PLATFORM_ADMIN_PERMISSIONS,
  FULL_PLATFORM_ADMIN_PERMISSIONS,
  type PlatformUserProfile,
} from "@mms/contracts";
import type { EntityDescriptor } from "@mms/fe-core/components/entityRegistryTypes";
import { PlatformAdminsTableView } from "@/platform/features/users/components/admin/PlatformAdminsTableView";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const permissions = vi.hoisted(() => ({ isSuperUser: true }));

vi.mock("@/platform/hooks/usePlatformPermissions", () => ({
  usePlatformPermissions: () => ({ isSuperUser: permissions.isSuperUser }),
}));

const admins: PlatformUserProfile[] = [
  {
    id: "admin-1",
    name: "Jane Super",
    email: "jane@example.com",
    role: "super_user",
    permissions: FULL_PLATFORM_ADMIN_PERMISSIONS,
    disabledAt: null,
    createdAt: "2025-01-01T00:00:00Z",
    emailVerifiedAt: "2025-01-02T00:00:00Z",
  },
  {
    id: "admin-2",
    name: "Bob Operator",
    email: "bob@example.com",
    role: "admin",
    permissions: DEFAULT_PLATFORM_ADMIN_PERMISSIONS,
    disabledAt: "2025-02-01T00:00:00Z",
    createdAt: "2025-01-15T00:00:00Z",
  },
];

const descriptor = {
  type: "platformUsers",
  titleKey: "platform.adminsTitle",
  getTableColumns: () => [
    { id: "name", label: "Name" },
    { id: "email", label: "Email" },
    { id: "role", label: "Role" },
    { id: "disabledAt", label: "Status" },
    { id: "createdAt", label: "Created At" },
  ],
  getCardFields: () => [],
  renderFieldValue: (fieldKey: string, entity: PlatformUserProfile) =>
    String(entity[fieldKey as keyof PlatformUserProfile] ?? ""),
  formatFieldValue: (fieldId: string, entity: PlatformUserProfile) =>
    String(entity[fieldId as keyof PlatformUserProfile] ?? ""),
} as unknown as EntityDescriptor<PlatformUserProfile>;

function renderTable(): string {
  return renderToStaticMarkup(
    <PlatformAdminsTableView
      admins={admins}
      descriptor={descriptor}
      onInspect={vi.fn()}
      onEditAccess={vi.fn()}
      onToggleStatus={vi.fn()}
      onDelete={vi.fn()}
      verifyPending={false}
      onVerifyEmail={vi.fn()}
    />,
  );
}

describe("PlatformAdminsTableView", () => {
  it("renders each descriptor column with its own field value", () => {
    const html = renderTable();

    expect(html).toContain("Jane Super");
    expect(html).toContain("jane@example.com");
    expect(html).toContain("bob@example.com");
    expect(html).toContain("platform.roleSuperUser");
    expect(html).toContain("platform.roleAdmin");
    expect(html).toContain("platform.adminActive");
    expect(html).toContain("platform.adminDisabled");
    expect(html).toContain("2025");
  });

  it("omits the row-actions column when the viewer cannot manage admins", () => {
    permissions.isSuperUser = false;
    try {
      const html = renderTable();
      expect(html).not.toContain("common.actions");
      // Selection stays available for bulk export.
      expect(html).toContain("Jane Super");
    } finally {
      permissions.isSuperUser = true;
    }
  });

  it("does not repeat the capability list in every column", () => {
    const html = renderTable();
    // The capability labels used to be rendered for Email, Role and Created At,
    // which made every row hundreds of pixels tall and mislabelled the columns.
    const capabilityCount = html.split("platform.permWorkspaces").length - 1;
    expect(capabilityCount).toBe(0);
  });
});
