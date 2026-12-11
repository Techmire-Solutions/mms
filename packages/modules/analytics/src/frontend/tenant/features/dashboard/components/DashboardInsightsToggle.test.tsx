import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CustomWidget } from "../../../lib/pinnedWidgetTypes";
import { DashboardInsightsToggle } from "./DashboardInsightsToggle.js";

/**
 * Typed as the real `CustomWidget`, not an inferred literal. The untyped version
 * silently omitted required fields and passed `vitest` (which transpiles without
 * typechecking) while failing CI's `tsc` build — typing the fixture is what makes
 * that drift impossible rather than merely currently-correct.
 */
const widget = (id: string): CustomWidget => ({
  id,
  title: id,
  category: "enrollment",
  collection: "students",
  operation: "count",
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
