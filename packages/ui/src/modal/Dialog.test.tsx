import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./Dialog";
import { Modal } from "./Modal";

const pressEscape = async () => {
  await act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
};

describe("shadcn Dialog primitive", () => {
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

  it("portals a modal dialog with shadcn slots and a 44px close button", async () => {
    await act(async () => {
      root.render(
        <Dialog open onOpenChange={() => {}}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rename</DialogTitle>
              <DialogDescription>Pick a new name</DialogDescription>
            </DialogHeader>
            <DialogFooter>Footer</DialogFooter>
          </DialogContent>
        </Dialog>,
      );
    });
    const content = document.querySelector<HTMLElement>('[data-slot="dialog-content"]');
    expect(content).not.toBeNull();
    expect(container.contains(content)).toBe(false);
    expect(content?.getAttribute("role")).toBe("dialog");
    expect(content?.getAttribute("aria-modal")).toBe("true");
    expect(document.querySelector('[data-slot="dialog-overlay"]')).not.toBeNull();
    for (const name of ["dialog-header", "dialog-footer", "dialog-title", "dialog-description"]) {
      expect(document.querySelector(`[data-slot="${name}"]`), name).not.toBeNull();
    }
    const close = document.querySelector<HTMLElement>('[data-slot="dialog-close"]');
    expect(close?.className).toContain("min-h-11");
  });
});

describe("Modal on Radix Dialog", () => {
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

  it("closes on Escape when dismissible", async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <Modal open onClose={onClose} title="Dismissible">
          <button type="button">Inside</button>
        </Modal>,
      );
    });
    expect(document.querySelector('[data-slot="dialog-content"]')).not.toBeNull();
    await pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores Escape when not dismissible", async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <Modal open onClose={onClose} title="Locked" dismissible={false}>
          <button type="button">Inside</button>
        </Modal>,
      );
    });
    await pressEscape();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("names an untitled modal from ariaLabel", async () => {
    await act(async () => {
      root.render(
        <Modal open onClose={() => {}} ariaLabel="Image preview">
          <p>Body</p>
        </Modal>,
      );
    });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const labelledBy = dialog?.getAttribute("aria-labelledby");
    const name = labelledBy
      ? document.getElementById(labelledBy)?.textContent
      : dialog?.getAttribute("aria-label");
    expect(name).toBe("Image preview");
  });
});
