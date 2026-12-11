import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardInsightsToggle } from "./DashboardInsightsToggle.js";

const widget = (id: string) => ({
  id,
  title: id,
  category: "enrollment",
  collection: "students" as const,
  operation: "count" as const,
  color: "#0ea5e9",
  isPinnedToDashboard: false,
});

const t = ((key: string) => key) as never;

describe("DashboardInsightsToggle", () => {
  it("reserves its own line box so the deferred block cannot push the page down", () => {
    const html = renderToStaticMarkup(
      <DashboardInsightsToggle
        widgets={[widget("a")]}
        showInsights={false}
        onToggle={() => {}}
        t={t}
      />,
    );

    // A fixed pixel placeholder is not allowed here (skeleton guidance §3):
    // the reservation lives on the real element, in `lh`, so it tracks font size.
    expect(html).toContain("min-block-size:calc(2 * 1lh)");
    expect(html).toContain('data-testid="dashboard-insights-toggle"');
  });

  it("keeps the disclosure's expanded state on the button", () => {
    const html = renderToStaticMarkup(
      <DashboardInsightsToggle widgets={[widget("a")]} showInsights onToggle={() => {}} t={t} />,
    );
    expect(html).toContain('aria-expanded="true"');
  });
});
