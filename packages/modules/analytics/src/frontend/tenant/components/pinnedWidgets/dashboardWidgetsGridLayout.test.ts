import { describe, expect, it } from "vitest";
import {
  DASHBOARD_WIDGETS_GRID_CLASS,
  getDashboardWidgetSpanClass,
} from "./dashboardWidgetsGridLayout";

const base = { widgetType: "kpi", isComposed: false, hasOverdueObligations: true };

describe("dashboard widgets grid layout", () => {
  it("uses a container-responsive wrapping flex layout in comfortable mode", () => {
    const comfortable = DASHBOARD_WIDGETS_GRID_CLASS.comfortable;
    expect(comfortable).toContain("flex");
    expect(comfortable).toContain("flex-wrap");
    expect(comfortable).toContain("items-stretch");
    expect(comfortable).not.toMatch(/(^|\s)(sm|md|lg):grid-cols-/);
  });

  it("keeps compact mode as a tight wrapping flex row", () => {
    expect(DASHBOARD_WIDGETS_GRID_CLASS.compact).toBe("flex flex-wrap gap-2.5 pt-1");
  });

  it("sizes single metric cards to fit 1-4 per row and fill remaining space", () => {
    const span = getDashboardWidgetSpanClass({ ...base, gridMode: "comfortable" });
    expect(span).toContain("flex-[1_1_220px]");
    expect(span).toContain("min-w-0");
  });

  it("gives composed panels a 2x basis so they span full width on narrow containers and share rows cleanly", () => {
    const span = getDashboardWidgetSpanClass({
      ...base,
      gridMode: "comfortable",
      isComposed: true,
    });
    expect(span).toContain("flex-[2_1_460px]");
    expect(span).toContain("min-w-0");
  });

  it("forces Overdue Obligations full-width only when it has rows", () => {
    const obligations = { ...base, widgetType: "overdue-obligations", isComposed: true };
    expect(getDashboardWidgetSpanClass({ ...obligations, gridMode: "comfortable" })).toContain(
      "basis-full",
    );
    expect(
      getDashboardWidgetSpanClass({
        ...obligations,
        gridMode: "comfortable",
        hasOverdueObligations: false,
      }),
    ).toContain("flex-[2_1_460px]");
  });

  it("never adds span classes in compact mode", () => {
    expect(getDashboardWidgetSpanClass({ ...base, gridMode: "compact", isComposed: true })).toBe(
      "",
    );
  });
});
