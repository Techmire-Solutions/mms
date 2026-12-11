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
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.documentElement.removeAttribute("dir");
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
