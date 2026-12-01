import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "./Sheet";
import { Drawer, DrawerContent, DrawerTitle } from "../drawer/Drawer";

describe("shadcn Sheet and Drawer", () => {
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

  it("renders an end-side modal sheet with logical edges and a 44px close", async () => {
    await act(async () =>
      root.render(
        <Sheet open onOpenChange={() => {}}>
          <SheetContent side="end">
            <SheetHeader>
              <SheetTitle>Record</SheetTitle>
              <SheetDescription>Details</SheetDescription>
            </SheetHeader>
            <SheetFooter>Foot</SheetFooter>
          </SheetContent>
        </Sheet>,
      ),
    );
    const content = document.querySelector<HTMLElement>('[data-slot="sheet-content"]');
    expect(content?.getAttribute("role")).toBe("dialog");
    expect(content?.getAttribute("aria-modal")).toBe("true");
    expect(content?.className).toContain("end-0");
    expect(content?.className).not.toMatch(/(^|\s)(right|left)-0(\s|$)/);
    for (const name of [
      "sheet-overlay",
      "sheet-header",
      "sheet-footer",
      "sheet-title",
      "sheet-description",
    ]) {
      expect(document.querySelector(`[data-slot="${name}"]`), name).not.toBeNull();
    }
    expect(document.querySelector<HTMLElement>('[data-slot="sheet-close"]')?.className).toContain(
      "min-h-11",
    );
  });

  it("closes a sheet on Escape", async () => {
    const onOpenChange = vi.fn();
    await act(async () =>
      root.render(
        <Sheet open onOpenChange={onOpenChange}>
          <SheetContent side="start">
            <SheetTitle>Nav</SheetTitle>
          </SheetContent>
        </Sheet>,
      ),
    );
    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders a vaul bottom drawer as a modal dialog with a drag handle", async () => {
    await act(async () =>
      root.render(
        <Drawer open onOpenChange={() => {}}>
          <DrawerContent>
            <DrawerTitle>Mobile record</DrawerTitle>
          </DrawerContent>
        </Drawer>,
      ),
    );
    const content = document.querySelector<HTMLElement>('[data-slot="drawer-content"]');
    expect(content?.getAttribute("role")).toBe("dialog");
    expect(content?.getAttribute("aria-modal")).toBe("true");
    expect(document.querySelector('[data-slot="drawer-handle"]')).not.toBeNull();
  });
});
