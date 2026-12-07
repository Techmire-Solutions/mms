import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Pencil, Trash2 } from "lucide-react";
import { RowActionsMenu, type RowActionItem } from "./RowActionsMenu";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const baseItems: RowActionItem[] = [
  { id: "edit", label: "Edit record", icon: Pencil, onSelect: vi.fn() },
  { id: "delete", label: "Delete record", icon: Trash2, tone: "destructive", onSelect: vi.fn() },
];

describe("RowActionsMenu", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("renders one 3-dot trigger with a record-specific accessible name", () => {
    const html = renderToStaticMarkup(
      <RowActionsMenu triggerLabel="Actions for Hadith" items={baseItems} />,
    );

    expect(html).toContain('aria-label="Actions for Hadith"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("min-h-11");
    // Closed: no item labels leak into the header markup.
    expect(html).not.toContain("Delete record");
  });

  it("renders nothing when every item is hidden and there are no extras", () => {
    const html = renderToStaticMarkup(
      <RowActionsMenu
        triggerLabel="Actions for Hadith"
        items={baseItems.map((item) => ({ ...item, hidden: true }))}
      />,
    );

    expect(html).toBe("");
  });

  it("opens one menu, renders items in order, and runs the selected command", async () => {
    const onEdit = vi.fn();
    await act(async () => {
      root.render(
        <RowActionsMenu
          open
          triggerLabel="Actions for Hadith"
          items={[{ ...baseItems[0], onSelect: onEdit }, baseItems[1]]}
        />,
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    expect(trigger).not.toBeNull();
    await act(async () => {
      trigger!.click();
    });

    const items = document.querySelectorAll<HTMLElement>('[role="menuitem"]');
    expect([...items].map((item) => item.textContent)).toEqual(["Edit record", "Delete record"]);

    await act(async () => {
      items[0].click();
    });
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("separates and marks destructive items", async () => {
    await act(async () => {
      root.render(<RowActionsMenu open triggerLabel="Actions for Hadith" items={baseItems} />);
    });

    const destructive = document.querySelector<HTMLElement>(
      '[role="menuitem"][data-variant="destructive"]',
    );
    expect(destructive?.textContent).toBe("Delete record");
    expect(document.querySelectorAll('[role="separator"]').length).toBeGreaterThan(0);
  });

  it("respects disabled and hidden items", async () => {
    const onDisabled = vi.fn();
    await act(async () => {
      root.render(
        <RowActionsMenu
          open
          triggerLabel="Actions for Hadith"
          items={[
            { id: "disabled", label: "Unavailable", onSelect: onDisabled, disabled: true },
            { id: "hidden", label: "Hidden action", hidden: true },
            { id: "visible", label: "Visible action", onSelect: vi.fn() },
          ]}
        />,
      );
    });

    expect(document.body.textContent).not.toContain("Hidden action");
    const disabled = document.querySelector<HTMLElement>('[role="menuitem"][data-disabled]');
    expect(disabled?.textContent).toBe("Unavailable");
    await act(async () => {
      disabled!.click();
    });
    expect(onDisabled).not.toHaveBeenCalled();
  });

  it("renders link items as real anchors that open in a new tab", async () => {
    await act(async () => {
      root.render(
        <RowActionsMenu
          open
          triggerLabel="Actions for Hadith"
          newTabLabel="Opens in a new tab"
          items={[
            { id: "open", label: "Open workspace", href: "https://tenant.example/", icon: Pencil },
          ]}
        />,
      );
    });

    const link = document.querySelector<HTMLAnchorElement>('a[href="https://tenant.example/"]');
    expect(link).not.toBeNull();
    expect(link!.target).toBe("_blank");
    expect(link!.rel).toBe("noopener noreferrer");
    expect(link!.textContent).toContain("Open workspace");
    expect(link!.textContent).toContain("Opens in a new tab");
  });

  it("renders extras before the destructive cluster", async () => {
    await act(async () => {
      root.render(
        <RowActionsMenu open triggerLabel="Actions for Hadith" items={baseItems}>
          <button type="button" role="menuitem">
            Message
          </button>
        </RowActionsMenu>,
      );
    });

    const text = document.body.textContent ?? "";
    expect(text.indexOf("Message")).toBeGreaterThan(text.indexOf("Edit record"));
    expect(text.indexOf("Message")).toBeLessThan(text.indexOf("Delete record"));
  });

  it("disables the trigger while the row action is busy", () => {
    const html = renderToStaticMarkup(
      <RowActionsMenu triggerLabel="Actions for Hadith" items={baseItems} busy />,
    );
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
  });
});
