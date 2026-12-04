import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlatformWorkspaceCreateAdminDialog } from "@/platform/features/workspaces/components/PlatformWorkspaceCreateAdminDialog";
import type { PlatformWorkspaceRow } from "@mms/contracts";

vi.mock("@mms/fe-core/components/Modal", () => ({
  Modal: ({
    open,
    title,
    subtitle,
    children,
    footer,
    saveLabel,
    cancelLabel,
  }: {
    open: boolean;
    title: string;
    subtitle?: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    saveLabel?: string;
    cancelLabel?: string;
  }) =>
    open ? (
      <div data-testid="modal">
        <h2>{title}</h2>
        {subtitle ? <h3>{subtitle}</h3> : null}
        <div>{children}</div>
        {footer ? <div>{footer}</div> : null}
        {cancelLabel ? <div>{cancelLabel}</div> : null}
        {saveLabel ? <div>{saveLabel}</div> : null}
      </div>
    ) : null,
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@/platform/features/contacts/components/PlatformContactPicker", () => ({
  PlatformContactPicker: () => <div data-testid="platform-contact-picker" />,
}));

const mockWorkspace: PlatformWorkspaceRow = {
  subdomain: "darul-ulum",
  madrasaName: "Darul Ulum",
  enabled: true,
  createdAt: "2026-01-01",
};

describe("PlatformWorkspaceCreateAdminDialog", () => {
  it("returns null when open is false or workspace is null", () => {
    const htmlClosed = renderToStaticMarkup(
      <PlatformWorkspaceCreateAdminDialog
        open={false}
        onOpenChange={vi.fn()}
        workspace={mockWorkspace}
        createPending={false}
        onConfirm={vi.fn()}
      />,
    );
    expect(htmlClosed).toBe("");

    const htmlNullWorkspace = renderToStaticMarkup(
      <PlatformWorkspaceCreateAdminDialog
        open={true}
        onOpenChange={vi.fn()}
        workspace={null}
        createPending={false}
        onConfirm={vi.fn()}
      />,
    );
    expect(htmlNullWorkspace).toBe("");
  });

  it("renders PlatformContactPicker and credential inputs without duplicate manual identity fields", () => {
    const html = renderToStaticMarkup(
      <PlatformWorkspaceCreateAdminDialog
        open={true}
        onOpenChange={vi.fn()}
        workspace={mockWorkspace}
        createPending={false}
        onConfirm={vi.fn()}
      />,
    );

    expect(html).toContain("platform.createAdminUser");
    expect(html).toContain("Darul Ulum");
    expect(html).toContain("darul-ulum");
    expect(html).toContain("platform-contact-picker");
    expect(html).not.toContain("platform.adminNameLabel");
    expect(html).not.toContain("platform.adminEmailLabel");
    expect(html).toContain("platform.initialPasswordLabel");
    expect(html).toContain("platform.confirmPlatformPassword");
    expect(html).toContain("platform.createAdminBtn");
  });
});
