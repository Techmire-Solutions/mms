import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Modal } from "./Modal";
import { ConfirmDialog } from "./AlertDialog";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("Modal & ConfirmDialog components", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders modal when open is true", async () => {
    const handleClose = vi.fn();
    await act(async () => {
      root.render(
        <Modal
          open={true}
          onClose={handleClose}
          title="Create Workspace"
          subtitle="Fill in details"
        >
          <div>Modal Body Content</div>
        </Modal>,
      );
    });

    // Radix portals the dialog to <body>.
    expect(document.body.textContent).toContain("Create Workspace");
    expect(document.body.textContent).toContain("Fill in details");
    expect(document.body.textContent).toContain("Modal Body Content");
  });

  it("does not render when open is false", async () => {
    await act(async () => {
      root.render(
        <Modal open={false} onClose={vi.fn()} title="Hidden Modal">
          <div>Hidden Content</div>
        </Modal>,
      );
    });

    expect(document.body.textContent).not.toContain("Hidden Modal");
  });

  it("renders backdrop with data-overlay-backdrop and handles light-dismiss click", async () => {
    const handleClose = vi.fn();
    await act(async () => {
      root.render(
        <Modal open={true} onClose={handleClose} dismissible={true} title="Light Dismiss Modal">
          <div>Content</div>
        </Modal>,
      );
    });

    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute("aria-modal")).toBe("true");

    const backdrop = document.querySelector("[data-overlay-backdrop='true']") as HTMLDivElement;
    expect(backdrop).toBeTruthy();
    expect(backdrop.className).toContain("overscroll-contain");

    // Radix registers its outside-press listener on the next tick and commits a
    // primary-button press outside the content on the following click.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      backdrop.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
      backdrop.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
    });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when close button is clicked", async () => {
    const handleClose = vi.fn();
    await act(async () => {
      root.render(
        <Modal open={true} onClose={handleClose} title="Test Modal">
          <div>Content</div>
        </Modal>,
      );
    });

    const closeBtn = document.querySelector("button[aria-label='Close']") as HTMLButtonElement;
    expect(closeBtn).toBeTruthy();
    await act(async () => closeBtn.click());
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("renders ConfirmDialog and handles confirm action", async () => {
    const handleConfirm = vi.fn();
    const handleOpenChange = vi.fn();

    await act(async () => {
      root.render(
        <ConfirmDialog
          open={true}
          onOpenChange={handleOpenChange}
          title="Delete Item"
          description="Are you sure you want to delete this record?"
          variant="destructive"
          onConfirm={handleConfirm}
        />,
      );
    });

    // Radix AlertDialog renders into portal attached to document.body
    expect(document.body.textContent).toContain("Delete Item");
    expect(document.body.textContent).toContain("Are you sure you want to delete this record?");

    const buttons = Array.from(document.body.querySelectorAll("button"));
    const deleteBtn = buttons.find((b) => b.textContent?.includes("Delete"));
    expect(deleteBtn).toBeTruthy();
    deleteBtn?.click();
    expect(handleConfirm).toHaveBeenCalledTimes(1);
    expect(handleOpenChange).toHaveBeenCalledWith(false);
  });

  it("locks body scroll when open and restores on unmount", async () => {
    // Radix (react-remove-scroll) marks <body> instead of mutating inline overflow.
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(false);
    await act(async () => {
      root.render(
        <Modal open={true} onClose={vi.fn()} title="Scroll Lock Test">
          <div>Content</div>
        </Modal>,
      );
    });
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(true);

    await act(async () => {
      root.render(
        <Modal open={false} onClose={vi.fn()} title="Scroll Lock Test">
          <div>Content</div>
        </Modal>,
      );
    });
    expect(document.body.hasAttribute("data-scroll-locked")).toBe(false);
  });

  it("restores focus to previously active element on unmount", async () => {
    const triggerBtn = document.createElement("button");
    triggerBtn.textContent = "Open";
    document.body.appendChild(triggerBtn);
    triggerBtn.focus();
    expect(document.activeElement).toBe(triggerBtn);

    await act(async () => {
      root.render(
        <Modal open={true} onClose={vi.fn()} title="Focus Restore Test">
          <button type="button">Inside</button>
        </Modal>,
      );
    });

    await act(async () => {
      root.render(
        <Modal open={false} onClose={vi.fn()} title="Focus Restore Test">
          <button type="button">Inside</button>
        </Modal>,
      );
    });

    // Radix restores focus on the tick after the dialog unmounts.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.activeElement).toBe(triggerBtn);
    triggerBtn.remove();
  });
});
