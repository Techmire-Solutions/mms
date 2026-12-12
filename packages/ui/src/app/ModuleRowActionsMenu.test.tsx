import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModuleRowActionsMenu } from "./ModuleRowActionsMenu";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function openMenu(container: HTMLElement): Promise<void> {
  const trigger = container.querySelector('button[aria-haspopup="menu"]');
  expect(trigger).not.toBeNull();
  await act(async () => {
    trigger!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    trigger!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

describe("ModuleRowActionsMenu", () => {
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

  it("renders Copy after Edit and invokes onCopy when clicked", async () => {
    const onEdit = vi.fn();
    const onCopy = vi.fn();
    await act(async () => {
      root.render(
        <ModuleRowActionsMenu
          triggerLabel="Actions for Student"
          editLabel="Edit"
          copyLabel="Copy"
          deleteLabel="Delete"
          archived={false}
          canWrite
          canDelete
          onEdit={onEdit}
          onCopy={onCopy}
          onDelete={vi.fn()}
        />,
      );
    });

    await openMenu(container);
    const items = Array.from(document.body.querySelectorAll('[role="menuitem"]'));
    expect(items.map((el) => el.textContent?.trim())).toEqual(["Edit", "Copy", "Delete"]);

    await act(async () => {
      items[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onCopy).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("supports canCopy independent of canWrite (e.g. posted voucher copy)", async () => {
    const onCopy = vi.fn();
    await act(async () => {
      root.render(
        <ModuleRowActionsMenu
          triggerLabel="Actions for Voucher"
          editLabel="Edit"
          copyLabel="Copy"
          deleteLabel="Delete"
          archived={false}
          canWrite={false}
          canCopy
          canDelete={false}
          onEdit={vi.fn()}
          onCopy={onCopy}
          onDelete={vi.fn()}
        />,
      );
    });

    await openMenu(container);
    const items = Array.from(document.body.querySelectorAll('[role="menuitem"]'));
    expect(items.map((el) => el.textContent?.trim())).toEqual(["Copy"]);
  });

  it("hides Copy when archived or canCopy is false", async () => {
    await act(async () => {
      root.render(
        <ModuleRowActionsMenu
          triggerLabel="Actions for Student"
          copyLabel="Copy"
          restoreLabel="Restore"
          archived
          canWrite
          canDelete
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onRestore={vi.fn()}
        />,
      );
    });

    await openMenu(container);
    const items = Array.from(document.body.querySelectorAll('[role="menuitem"]'));
    expect(items.map((el) => el.textContent?.trim())).toEqual(["Restore"]);
  });
});
