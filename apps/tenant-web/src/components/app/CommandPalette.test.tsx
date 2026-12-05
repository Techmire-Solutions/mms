import React, { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The palette is a Radix dialog portalled to <body>, which static server markup
 * omits; render into the DOM and collect the host plus any portals.
 */
async function renderMarkup(node: React.ReactNode): Promise<string> {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(node));
  const html = Array.from(document.body.children)
    .map((el) => (el === host ? host.innerHTML : el.outerHTML))
    .join("");
  await act(async () => root.unmount());
  host.remove();
  return html;
}
import { MemoryRouter } from "react-router-dom";
import { CommandPalette } from "./CommandPalette";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@mms/fe-core/tenant", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/fe-core/tenant")>();
  return {
    ...actual,

    useReducedMotion: () => true,
  };
});

describe("CommandPalette Component", () => {
  it("renders null when closed", async () => {
    const html = await renderMarkup(
      <MemoryRouter>
        <CommandPalette open={false} onClose={vi.fn()} />
      </MemoryRouter>,
    );
    expect(html).toBe("");
  });

  it("renders search input, dialog, and command list when open", async () => {
    const html = await renderMarkup(
      <MemoryRouter>
        <CommandPalette open={true} onClose={vi.fn()} />
      </MemoryRouter>,
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('role="listbox"');
    // cmdk owns the listbox id and points the combobox at it.
    expect(html).toMatch(/aria-controls="[^"]+"/);
  });
});
