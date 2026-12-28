import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubTabBar, type SubTab } from "@mms/ui/app/SubTabBar";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("SubTabBar", () => {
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

  const mockTabs: readonly SubTab<"general" | "security" | "billing">[] = [
    { key: "general", label: "General", badge: 3 },
    { key: "security", label: "Security" },
    { key: "billing", label: "Billing" },
  ];

  it("renders pill variant by default and triggers onChange", async () => {
    const handleChange = vi.fn();

    await act(async () => {
      root.render(<SubTabBar tabs={mockTabs} value="general" onChange={handleChange} />);
    });

    expect(container.textContent).toContain("General");
    expect(container.textContent).toContain("3");
    expect(container.textContent).toContain("Security");

    const securityButton = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Security"),
    );
    expect(securityButton).toBeDefined();

    await act(async () => {
      securityButton?.click();
    });

    expect(handleChange).toHaveBeenCalledWith("security");
  });

  it("renders underline variant", async () => {
    const handleChange = vi.fn();

    await act(async () => {
      root.render(
        <SubTabBar tabs={mockTabs} value="billing" onChange={handleChange} variant="underline" />,
      );
    });

    expect(container.textContent).toContain("Billing");
    const selectedTab = container.querySelector('[aria-selected="true"]');
    expect(selectedTab?.textContent).toContain("Billing");
  });

  it("shows a scroll arrow only at the edge that hides tabs", async () => {
    const size = (name: "scrollWidth" | "clientWidth", value: number) =>
      vi.spyOn(HTMLElement.prototype, name, "get").mockReturnValue(value);
    size("scrollWidth", 600);
    size("clientWidth", 300);
    try {
      await act(async () => {
        root.render(
          <SubTabBar tabs={mockTabs} value="general" onChange={vi.fn()} variant="underline" />,
        );
      });
      const edges = () =>
        Array.from(container.querySelectorAll('[data-slot="tab-scroll-cue"]')).map((cue) =>
          cue.getAttribute("data-edge"),
        );
      expect(edges()).toEqual(["end"]);

      const tablist = container.querySelector<HTMLElement>('[role="tablist"]');
      await act(async () => {
        if (tablist) tablist.scrollLeft = 300;
        tablist?.dispatchEvent(new Event("scroll"));
      });
      expect(edges()).toEqual(["start"]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("associates underline tabs with panels and supports arrow navigation", async () => {
    const handleChange = vi.fn();
    await act(async () => {
      root.render(
        <SubTabBar
          tabs={mockTabs}
          value="general"
          onChange={handleChange}
          variant="underline"
          panelIdPrefix="drawer"
          linkPanels
        />,
      );
    });

    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs[0]?.id).toBe("drawer-tab-general");
    expect(tabs[0]?.getAttribute("aria-controls")).toBe("drawer-panel-general");
    expect(tabs[0]?.tabIndex).toBe(0);
    expect(tabs[1]?.tabIndex).toBe(-1);

    const tablist = container.querySelector<HTMLElement>('[role="tablist"]');
    await act(async () => {
      tablist?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });

    expect(handleChange).toHaveBeenCalledWith("security");
    expect(document.activeElement?.textContent).toContain("Security");
  });

  it("renders accordion variant when children are provided", async () => {
    const handleChange = vi.fn();

    await act(async () => {
      root.render(
        <SubTabBar tabs={mockTabs} value="general" onChange={handleChange}>
          <div data-testid="panel-content">Content for general</div>
        </SubTabBar>,
      );
    });

    expect(container.textContent).toContain("Content for general");
    expect(container.querySelector('[aria-expanded="true"]')).toBeDefined();
  });
});
