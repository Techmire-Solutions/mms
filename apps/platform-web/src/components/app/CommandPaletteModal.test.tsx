import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommandPaletteModal } from "@mms/fe-core/components/CommandPaletteModal";
import { CommandResultsList } from "@mms/ui/app/CommandResultsList";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

interface Item {
  id: string;
  label: string;
}

const ITEMS: Item[] = [
  { id: "a", label: "First result" },
  { id: "b", label: "Second result" },
];

function Palette({
  open,
  onClose,
  onSelect = () => {},
}: {
  open: boolean;
  onClose: () => void;
  onSelect?: (item: Item) => void;
}): React.JSX.Element {
  return (
    <CommandPaletteModal
      open={open}
      onClose={onClose}
      ariaLabel="Command palette"
      searchPlaceholder="Search"
      query=""
      onQueryChange={() => {}}
    >
      <CommandResultsList<Item>
        sections={[{ category: "Pages", items: ITEMS }]}
        getItemId={(item) => item.id}
        onSelect={onSelect}
        renderRow={(item) => <span>{item.label}</span>}
      />
    </CommandPaletteModal>
  );
}

const key = async (target: Element | null, name: string) => {
  await act(async () => {
    target?.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
    );
  });
};

describe("CommandPaletteModal (shadcn CommandDialog + cmdk)", () => {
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

  it("opens a modal dialog with focus on the cmdk combobox, and keeps Tab inside it", async () => {
    await act(async () => root.render(<Palette open onClose={() => {}} />));
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    const input = dialog?.querySelector<HTMLInputElement>('input[role="combobox"]');
    expect(input).not.toBeNull();
    expect(dialog?.contains(document.activeElement)).toBe(true);

    input?.focus();
    await key(input ?? null, "Tab");
    expect(dialog?.contains(document.activeElement)).toBe(true);
  });

  it("moves the active result with ArrowDown and selects it with Enter", async () => {
    const onSelect = vi.fn();
    await act(async () => root.render(<Palette open onClose={() => {}} onSelect={onSelect} />));
    const options = () => Array.from(document.querySelectorAll('[role="option"]'));
    expect(options()[0]?.getAttribute("data-selected")).toBe("true");

    const input = document.querySelector<HTMLInputElement>('input[role="combobox"]');
    await key(input, "ArrowDown");
    expect(options()[1]?.getAttribute("data-selected")).toBe("true");

    await key(input, "Enter");
    expect(onSelect).toHaveBeenCalledWith(ITEMS[1]);
  });

  it("closes on Escape", async () => {
    const onClose = vi.fn();
    await act(async () => root.render(<Palette open onClose={onClose} />));
    await key(document.activeElement, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("returns focus to the element that opened it", async () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Open palette";
    document.body.appendChild(trigger);
    trigger.focus();

    await act(async () => root.render(<Palette open onClose={() => {}} />));
    await act(async () => root.render(<Palette open={false} onClose={() => {}} />));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(document.activeElement).toBe(trigger);
  });
});
