import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pencil, Trash2 } from "lucide-react";
import { DataTableRowActions } from "./DataTableRowActions";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("DataTableRowActions", () => {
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

  it("renders one overflow trigger instead of inline action buttons", async () => {
    await act(async () => {
      root.render(
        <DataTableRowActions
          triggerLabel="Actions for Fiscal 2026"
          actions={[
            { id: "edit", label: "Edit Fiscal 2026", icon: Pencil, onClick: vi.fn() },
            {
              id: "delete",
              label: "Delete Fiscal 2026",
              icon: Trash2,
              tone: "destructive",
              onClick: vi.fn(),
            },
          ]}
        />,
      );
    });

    expect(container.querySelectorAll("button").length).toBe(1);
    expect(
      container.querySelector('button[aria-haspopup="menu"]')?.getAttribute("aria-label"),
    ).toBe("Actions for Fiscal 2026");
  });

  it("maps hidden and disabled actions into the menu", async () => {
    const onVisible = vi.fn();
    await act(async () => {
      root.render(
        <DataTableRowActions
          open
          triggerLabel="Actions for Fiscal 2026"
          actions={[
            { id: "hidden", label: "Hidden action", icon: Pencil, onClick: vi.fn(), hidden: true },
            {
              id: "disabled",
              label: "Disabled action",
              icon: Pencil,
              onClick: vi.fn(),
              disabled: true,
            },
            { id: "visible", label: "Visible action", icon: Pencil, onClick: onVisible },
          ]}
        />,
      );
    });

    expect(document.body.textContent).not.toContain("Hidden action");
    expect(document.querySelector('[role="menuitem"][data-disabled]')?.textContent).toBe(
      "Disabled action",
    );

    const visible = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === "Visible action",
    );
    await act(async () => {
      visible!.click();
    });
    expect(onVisible).toHaveBeenCalledTimes(1);
  });
});
