import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ConfirmDialog } from "./AlertDialog";

describe("AlertDialog (shadcn) contract", () => {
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

  const renderConfirm = (open: boolean) =>
    root.render(
      <ConfirmDialog
        open={open}
        onOpenChange={() => {}}
        title="Archive record"
        description="It can be restored from Trash."
        onConfirm={() => {}}
      />,
    );

  it("tags every part with its shadcn data-slot", async () => {
    await act(async () => renderConfirm(true));
    for (const name of [
      "alert-dialog-overlay",
      "alert-dialog-content",
      "alert-dialog-header",
      "alert-dialog-footer",
      "alert-dialog-title",
      "alert-dialog-description",
      "alert-dialog-action",
      "alert-dialog-cancel",
    ]) {
      expect(document.querySelector(`[data-slot="${name}"]`), name).not.toBeNull();
    }
    const content = document.querySelector('[data-slot="alert-dialog-content"]');
    expect(content?.getAttribute("role")).toBe("alertdialog");
  });

  it("returns focus to the opener when a controlled confirm closes", async () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    await act(async () => renderConfirm(true));
    expect(document.activeElement).not.toBe(opener);
    await act(async () => renderConfirm(false));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.activeElement).toBe(opener);
  });
});
