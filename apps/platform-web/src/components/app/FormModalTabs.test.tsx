import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { User, Phone, Award } from "lucide-react";
import { FormModalTabs } from "@mms/fe-core/components/FormModalTabs";

describe("FormModalTabs", () => {
  const tabs = [
    { key: "basic", label: "Basic Info", icon: User },
    { key: "phones", label: "Phone Numbers", icon: Phone, badge: 2 },
    { key: "skills", label: "Skills", icon: Award, badge: 1, tone: "destructive" as const },
  ];

  it("renders tab bar with desktop sidebar responsive classes", () => {
    const html = renderToStaticMarkup(
      <FormModalTabs tabs={tabs} activeTab="basic" onTabChange={vi.fn()}>
        <div>Tab content</div>
      </FormModalTabs>,
    );

    // Root container supports vertical sidebar layout on desktop
    expect(html).toContain("md:flex-row");

    // Tab list renders as a sidebar with border-e and w-56 on desktop
    expect(html).toContain("md:w-56");
    expect(html).toContain("md:flex-col");
    expect(html).toContain("md:border-e");

    // All tabs and badges rendered
    expect(html).toContain("Basic Info");
    expect(html).toContain("Phone Numbers");
    expect(html).toContain("Skills");
    expect(html).toContain("Tab content");
  });

  it("keeps the phone tab bar to one scrollable row however many tabs there are", () => {
    // A wrapping grid grew with the tab count and left the fields no height on phones.
    const html = renderToStaticMarkup(
      <FormModalTabs tabs={tabs} activeTab="basic" onTabChange={vi.fn()}>
        <div>Tab content</div>
      </FormModalTabs>,
    );
    const list = new DOMParser()
      .parseFromString(html, "text/html")
      .querySelector('[role="tablist"]');

    expect(list?.className).toContain("overflow-x-auto");
    expect(list?.className).not.toContain("grid-cols");
  });

  it("renders error badge with destructive styling", () => {
    const html = renderToStaticMarkup(
      <FormModalTabs tabs={tabs} activeTab="basic" onTabChange={vi.fn()}>
        <div>Tab content</div>
      </FormModalTabs>,
    );

    expect(html).toContain("bg-destructive");
  });

  it("wires tabs to their panel through the shadcn Tabs (Radix) parts", () => {
    const html = renderToStaticMarkup(
      <FormModalTabs tabs={tabs} activeTab="phones" onTabChange={vi.fn()}>
        <div>Tab content</div>
      </FormModalTabs>,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    const triggers = Array.from(doc.querySelectorAll('[role="tab"]'));
    expect(triggers).toHaveLength(3);
    for (const trigger of triggers) {
      expect(trigger.getAttribute("data-slot")).toBe("tabs-trigger");
      expect(trigger.getAttribute("aria-controls")).toBeTruthy();
    }
    const active = triggers.find((trigger) => trigger.getAttribute("aria-selected") === "true");
    const panel = doc.querySelector('[role="tabpanel"]');
    expect(panel?.textContent).toContain("Tab content");
    expect(panel?.id).toBe(active?.getAttribute("aria-controls"));
    expect(panel?.getAttribute("aria-labelledby")).toBe(active?.id);
  });
});
