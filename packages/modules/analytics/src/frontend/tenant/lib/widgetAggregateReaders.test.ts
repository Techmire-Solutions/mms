import { describe, expect, it } from "vitest";
import { formatGenericWidgetValue } from "./widgetAggregateReaders";
import type { CustomWidget } from "./pinnedWidgetTypes";

function widget(overrides: Partial<CustomWidget>): CustomWidget {
  return {
    id: "w-threshold",
    title: "Threshold",
    category: "students",
    collection: "students",
    operation: "count",
    color: "emerald",
    isPinnedToDashboard: true,
    ...overrides,
  } as CustomWidget;
}

describe("formatGenericWidgetValue — threshold isAlert", () => {
  it("flags `lt` when the value is below the threshold", () => {
    const w = widget({ thresholdEnabled: true, thresholdCondition: "lt", thresholdValue: 50 });
    expect(formatGenericWidgetValue(w, { value: 40, totalCount: 10 }).isAlert).toBe(true);
    expect(formatGenericWidgetValue(w, { value: 60, totalCount: 10 }).isAlert).toBe(false);
  });

  it("flags `gt` when the value is above the threshold", () => {
    const w = widget({ thresholdEnabled: true, thresholdCondition: "gt", thresholdValue: 50 });
    expect(formatGenericWidgetValue(w, { value: 60, totalCount: 10 }).isAlert).toBe(true);
    expect(formatGenericWidgetValue(w, { value: 40, totalCount: 10 }).isAlert).toBe(false);
  });

  it("flags `equals` only on an exact match", () => {
    const w = widget({
      thresholdEnabled: true,
      thresholdCondition: "equals",
      thresholdValue: 50,
    });
    expect(formatGenericWidgetValue(w, { value: 50, totalCount: 10 }).isAlert).toBe(true);
    expect(formatGenericWidgetValue(w, { value: 51, totalCount: 10 }).isAlert).toBe(false);
  });

  it("never alerts when the threshold is disabled", () => {
    const w = widget({ thresholdEnabled: false, thresholdCondition: "lt", thresholdValue: 50 });
    expect(formatGenericWidgetValue(w, { value: 1, totalCount: 10 }).isAlert).toBe(false);
  });
});
