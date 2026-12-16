import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DisclosureSection } from "./DisclosureSection";

describe("DisclosureSection", () => {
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
  });

  const details = () => container.querySelector<HTMLDetailsElement>("details");
  const summary = () => container.querySelector<HTMLElement>("summary");

  it("renders a native details/summary with title, summary text and a 44px trigger", async () => {
    await act(async () =>
      root.render(
        <DisclosureSection id="fee" title="Fee" summary="No fee" open={false}>
          <p>Body</p>
        </DisclosureSection>,
      ),
    );
    expect(details()?.id).toBe("fee");
    expect(details()?.open).toBe(false);
    expect(summary()?.textContent).toContain("Fee");
    expect(summary()?.textContent).toContain("No fee");
    expect(summary()?.className).toContain("min-h-11");
    // Guide: headings inside <summary> are dropped by screen readers.
    expect(summary()?.querySelector("h1,h2,h3,h4,h5,h6")).toBeNull();
    expect(container.textContent).toContain("Body");
  });

  it("reflects the controlled open prop", async () => {
    await act(async () =>
      root.render(
        <DisclosureSection id="fee" title="Fee" open>
          <p>Body</p>
        </DisclosureSection>,
      ),
    );
    expect(details()?.open).toBe(true);
  });

  it("forces the section open and marks the error tone when hasError is set", async () => {
    await act(async () =>
      root.render(
        <DisclosureSection id="fee" title="Fee" open={false} hasError errorLabel="Has errors">
          <p>Body</p>
        </DisclosureSection>,
      ),
    );
    expect(details()?.open).toBe(true);
    expect(details()?.getAttribute("data-error")).toBe("true");
    expect(summary()?.textContent).toContain("Has errors");
  });

  it("reports user toggles through onOpenChange", async () => {
    const onOpenChange = vi.fn();
    await act(async () =>
      root.render(
        <DisclosureSection id="fee" title="Fee" open={false} onOpenChange={onOpenChange}>
          <p>Body</p>
        </DisclosureSection>,
      ),
    );
    const element = details();
    if (!element) throw new Error("details missing");
    await act(async () => {
      element.open = true;
      element.dispatchEvent(new Event("toggle"));
    });
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("does not report a toggle that only mirrors the controlled prop", async () => {
    const onOpenChange = vi.fn();
    await act(async () =>
      root.render(
        <DisclosureSection id="fee" title="Fee" open onOpenChange={onOpenChange}>
          <p>Body</p>
        </DisclosureSection>,
      ),
    );
    const element = details();
    if (!element) throw new Error("details missing");
    await act(async () => {
      element.dispatchEvent(new Event("toggle"));
    });
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
