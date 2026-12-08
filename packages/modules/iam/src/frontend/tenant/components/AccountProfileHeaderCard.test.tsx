import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { TenantUserProfile } from "@mms/contracts";
import { AccountProfileHeaderCard } from "./AccountProfileHeaderCard";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../host/useWorkspaceRoles", () => ({
  useWorkspaceRoles: () => [
    {
      id: "super_admin",
      labelKey: "users.role.superAdmin",
      descriptionKey: "users.role.superAdminDesc",
      badgeVariant: "primary",
      isSystem: true,
      permissions: {},
    },
    {
      id: "role_custom_coordinator",
      labelKey: "users.role.custom",
      descriptionKey: "users.role.customDesc",
      customLabel: "Quran Coordinator",
      badgeVariant: "primary",
      isSystem: false,
      permissions: {},
    },
  ],
}));

const profile = {
  id: "u-1",
  loginEmail: "admin@example.com",
  name: "Ayesha Rahman",
  role: "super_admin",
  workspaceSubdomain: "demo",
  contact: null,
} as unknown as TenantUserProfile;

describe("AccountProfileHeaderCard", () => {
  it("renders h2 heading and localized role label instead of raw role id", () => {
    const html = renderToStaticMarkup(
      <AccountProfileHeaderCard
        profile={profile}
        name="Ayesha Rahman"
        completeness={0}
        avatarGradient="from-primary to-primary/70"
        fileInputRef={{ current: null }}
        onFileChange={vi.fn()}
      />,
    );

    expect(html).toContain("<h2");
    expect(html).not.toContain("<h1");
    expect(html).toContain("users.role.superAdmin");
    expect(html).not.toContain("Super_admin");
  });

  it("renders custom workspace role labels when assigned to a custom role", () => {
    const html = renderToStaticMarkup(
      <AccountProfileHeaderCard
        profile={{ ...profile, role: "role_custom_coordinator" }}
        name="Ayesha Rahman"
        completeness={0}
        avatarGradient="from-primary to-primary/70"
        fileInputRef={{ current: null }}
        onFileChange={vi.fn()}
      />,
    );

    expect(html).toContain("Quran Coordinator");
  });
});
