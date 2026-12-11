import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./RouteStatusFallback", () => ({
  default: ({ heading }: { heading?: React.ReactNode }) => <div data-fallback>{heading}</div>,
}));

import { TENANT_BOOT_TITLE, TenantBootFallback } from "./TenantBootFallback";

/**
 * The tenant boot fallback keeps the island's dark heading through the loading
 * states so the island→app hand-off does not wash out (`SCORE-MODEL.md` §22.4).
 */
describe("TenantBootFallback", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    document.documentElement.removeAttribute("dir");
    // The fallback holds its first commit until `applyAppTheme()` writes the
    // resolved scheme; tests that assert the visible fallback must look settled.
    document.documentElement.dataset.theme = "light";
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.documentElement.removeAttribute("dir");
    delete document.documentElement.dataset.theme;
  });

  it("renders the island's boot heading for LTR", async () => {
    await act(async () => root.render(<TenantBootFallback />));
    expect(container.textContent).toContain(TENANT_BOOT_TITLE);
  });

  it("omits the heading on entry routes, where the dashboard copy is wrong", async () => {
    await act(async () => root.render(<TenantBootFallback showHeading={false} />));
    expect(container.textContent).not.toContain(TENANT_BOOT_TITLE);
  });

  it("omits the heading for RTL documents, matching the island rule", async () => {
    document.documentElement.setAttribute("dir", "rtl");
    await act(async () => root.render(<TenantBootFallback />));
    expect(container.textContent).not.toContain(TENANT_BOOT_TITLE);
  });
});

describe("TenantBootFallback theme gating", () => {
  it("withholds the shell until the resolved theme is written to :root", async () => {
    delete document.documentElement.dataset.theme;
    const localContainer = document.createElement("div");
    document.body.appendChild(localContainer);
    const localRoot = createRoot(localContainer);

    await act(async () => localRoot.render(<TenantBootFallback />));
    // Nothing painted: the document island is still on screen, and committing the
    // shell here would use the pre-theme palette (the /users a11y failure).
    expect(localContainer.textContent).toBe("");

    await act(async () => {
      document.documentElement.dataset.theme = "light";
    });
    await act(async () => localRoot.render(<TenantBootFallback />));
    expect(localContainer.textContent).toContain(TENANT_BOOT_TITLE);

    await act(async () => localRoot.unmount());
    localContainer.remove();
    delete document.documentElement.dataset.theme;
  });
});
