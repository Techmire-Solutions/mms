import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { PermissionMatrix } from "./PermissionMatrix";
import { PERMISSION_ACTIONS, RBAC_MODULE_REGISTRY } from "@mms/contracts";

const mediaState = vi.hoisted(() => ({ desktop: false }));

vi.mock("@mms/fe-core/tenant", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/fe-core/tenant")>()),
  useMediaQuery: () => mediaState.desktop,
}));

// Mock useTranslation
vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (k: string) => k,
    locale: "en",
    dir: "ltr",
  }),
}));

describe("PermissionMatrix", () => {
  const defaultProps = {
    modules: RBAC_MODULE_REGISTRY,
    perms: {
      students: ["read", "create"] as ("read" | "create")[],
      finance: ["read"] as "read"[],
    },
    readOnly: false,
    onToggle: vi.fn(),
    onSelectAll: vi.fn(),
    onClearAll: vi.fn(),
  };

  it("renders all module groups and header cells", () => {
    const html = renderToStaticMarkup(<PermissionMatrix {...defaultProps} viewMode="table" />);
    expect(html).toContain("users.permissions.colModule");
    expect(html).toContain("users.permission.read");
    expect(html).toContain("users.permission.create");
    expect(html).toContain("users.permission.update");
    expect(html).toContain("users.permission.delete");
    expect(html).toContain("common.columns.searchPlaceholder");
  });

  it("renders empty state when no modules provided", () => {
    const html = renderToStaticMarkup(<PermissionMatrix {...defaultProps} modules={[]} />);
    expect(html).toContain("users.permissions.emptyRoles");
  });

  it("renders cards mode without table element", () => {
    const html = renderToStaticMarkup(<PermissionMatrix {...defaultProps} viewMode="cards" />);
    expect(html).not.toContain("<table");
    expect(html).toContain("students");
  });

  it("renders table mode with table element", () => {
    const html = renderToStaticMarkup(<PermissionMatrix {...defaultProps} viewMode="table" />);
    expect(html).toContain("<table");
    expect(html).toContain("users.permissions.colModule");
  });

  it("keeps the visible All text inside the deselect header button's accessible name", () => {
    const module = RBAC_MODULE_REGISTRY[0]!;
    const html = renderToStaticMarkup(
      <PermissionMatrix
        {...defaultProps}
        modules={[module]}
        perms={{ [module.id]: [...PERMISSION_ACTIONS] }}
        viewMode="table"
      />,
    );

    // WCAG 2.5.3: the aria-label previously said only "Deselect" while the
    // visible label was "All", which axe reports as label-content-name-mismatch.
    expect(html).toContain('aria-label="users.permissions.colAll: common.deselect"');
    expect(html).toContain("users.permissions.colAll");
  });

  it("renders exactly one layout in automatic mode (no dual render)", () => {
    // Mobile: the desktop table markup must not be present at all.
    mediaState.desktop = false;
    const mobileHtml = renderToStaticMarkup(<PermissionMatrix {...defaultProps} />);
    expect(mobileHtml).not.toContain("<table");

    // Desktop: the table renders instead of the mobile list.
    mediaState.desktop = true;
    const desktopHtml = renderToStaticMarkup(<PermissionMatrix {...defaultProps} />);
    expect(desktopHtml).toContain("<table");

    mediaState.desktop = false;
  });
});
