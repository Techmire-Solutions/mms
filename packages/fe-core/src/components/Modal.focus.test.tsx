import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Modal } from "./Modal";

/**
 * First-open focus policy: the panel owns initial focus (announcing its accessible
 * name) instead of Radix focusing the first header action/close button.
 */
describe("Modal first-open focus", () => {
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

  it("focuses the dialog panel, not the close button or a header action", async () => {
    await act(async () => {
      root.render(
        <Modal
          open
          onClose={() => {}}
          title="Focus target"
          headerActions={
            <button type="button" aria-label="Delete">
              Delete
            </button>
          }
        >
          <input id="modal-name" aria-label="Name" />
        </Modal>,
      );
    });

    const panel = document.querySelector('[role="dialog"]');
    expect(panel).not.toBeNull();
    expect(document.activeElement).toBe(panel);
    expect(document.activeElement?.getAttribute("aria-label")).not.toBe("Delete");
  });

  it("leaves focus on an explicitly auto-focused field", async () => {
    await act(async () => {
      root.render(
        <Modal open onClose={() => {}} title="Auto focus">
          <input id="auto-field" aria-label="Auto field" autoFocus />
        </Modal>,
      );
    });

    expect(document.activeElement?.id).toBe("auto-field");
  });
});
