import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { WorkspaceRole } from "@mms/contracts";
import { RolesListSidebar } from "./RolesListSidebar";

const role: WorkspaceRole = {
  id: "principal",
  labelKey: "users.role.principal",
  descriptionKey: "users.role.principalDesc",
  isSystem: true,
  badgeVariant: "primary",
  permissions: {},
};

const t = ((key: string) => key) as unknown as Parameters<typeof RolesListSidebar>[0]["t"];

describe("RolesListSidebar", () => {
  it("lets a role description wrap instead of clipping it inside the select button", () => {
    const html = renderToStaticMarkup(
      <RolesListSidebar
        roles={[role]}
        displayRole={role}
        isAdmin
        requestSelectRole={vi.fn()}
        requestEditRole={vi.fn()}
        t={t}
      />,
    );

    expect(html).toContain("users.role.principalDesc");
    // Button defaults to `whitespace-nowrap`; multi-line role cards must reset it.
    expect(html).toContain("whitespace-normal");
  });
});
