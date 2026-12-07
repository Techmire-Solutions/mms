import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceRowActions } from "./WorkspaceRowActions";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const baseProps = {
  subdomain: "acme",
  enabled: true,
  busy: false,
  deletePending: false,
  tenantLink: "https://acme.example/",
  onToggle: vi.fn(),
  onOpenModules: vi.fn(),
};

async function renderAndOpen(
  ui: React.ReactElement,
): Promise<{ container: HTMLDivElement; root: Root }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(ui));
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
  if (!trigger) throw new Error("workspace actions trigger not found");
  await act(async () => {
    trigger.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    trigger.click();
  });
  return { container, root };
}

function menuItems(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
}

describe("WorkspaceRowActions", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.clearAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders one 3-dot menu with the workspace name in its label", async () => {
    const { container, root } = await renderAndOpen(
      <WorkspaceRowActions
        {...baseProps}
        onOpenModules={vi.fn()}
        onOpenDelete={vi.fn()}
        onOpenResetPassword={vi.fn()}
        onOpenCreateAdmin={vi.fn()}
        onOpenRename={vi.fn()}
      />,
    );

    const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    expect(trigger?.getAttribute("aria-label")).toBe("common.actionsFor");
    expect(menuItems()).toHaveLength(6);
    expect(menuItems()[0]?.textContent).toContain("platform.openWorkspace");
    expect(menuItems()[5]?.getAttribute("data-variant")).toBe("destructive");

    await act(async () => root.unmount());
  });

  it("opens the workspace as a real new-tab link", async () => {
    const { root } = await renderAndOpen(
      <WorkspaceRowActions {...baseProps} onOpenModules={vi.fn()} />,
    );

    const link = document.querySelector<HTMLAnchorElement>('a[href="https://acme.example/"]');
    expect(link).not.toBeNull();
    expect(link!.target).toBe("_blank");
    expect(link!.rel).toBe("noopener noreferrer");

    await act(async () => root.unmount());
  });

  it("hides management items whose handlers are absent", async () => {
    const { root } = await renderAndOpen(
      <WorkspaceRowActions {...baseProps} onOpenModules={vi.fn()} />,
    );

    // Open Workspace + Modules only.
    expect(menuItems()).toHaveLength(2);
    expect(menuItems()[0]?.textContent).toContain("platform.openWorkspace");
    expect(menuItems()[1]?.textContent).toBe("platform.modulesTitle");

    await act(async () => root.unmount());
  });

  it("keeps the switches in the card footer and the menu beside them", async () => {
    const { container, root } = await renderAndOpen(
      <WorkspaceRowActions
        {...baseProps}
        variant="card"
        onOpenModules={vi.fn()}
        onToggleEmailVerification={vi.fn()}
      />,
    );

    expect(container.querySelector('[id="toggle-acme"]')).not.toBeNull();
    expect(container.querySelector('[id="toggle-verify-acme"]')).not.toBeNull();
    expect(container.querySelectorAll('button[aria-haspopup="menu"]')).toHaveLength(1);

    await act(async () => root.unmount());
  });
});
