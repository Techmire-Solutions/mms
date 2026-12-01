import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Toaster } from "./Toaster";
import { toast } from "./toastStore";

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

describe("Toaster on sonner", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<Toaster />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("renders a typed sonner toast for each notify variant", async () => {
    await act(async () => {
      toast({ title: "Saved", description: "Record updated", variant: "success" });
    });
    await flush();
    const item = document.querySelector<HTMLElement>("[data-sonner-toast]");
    expect(item?.getAttribute("data-type")).toBe("success");
    expect(item?.textContent).toContain("Saved");
    expect(item?.textContent).toContain("Record updated");
  });

  it("maps destructive to an error toast and renders a label/onClick action", async () => {
    const onUndo = vi.fn();
    await act(async () => {
      toast({
        title: "Archived",
        variant: "destructive",
        action: { label: "Undo", onClick: onUndo },
      });
    });
    await flush();
    const item = Array.from(document.querySelectorAll<HTMLElement>("[data-sonner-toast]")).find(
      (el) => el.textContent?.includes("Archived"),
    );
    expect(item?.getAttribute("data-type")).toBe("error");
    const button = item?.querySelector<HTMLButtonElement>("[data-button]");
    expect(button?.textContent).toBe("Undo");
    await act(async () => button?.click());
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});
