import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { TenantUserProfile } from "@mms/contracts";
import { AccountProfileHeaderCard } from "./AccountProfileHeaderCard";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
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
  it("renders the localized role label instead of the raw role id", () => {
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

    expect(html).toContain("users.role.superAdmin");
    expect(html).not.toContain("Super_admin");
  });
});
