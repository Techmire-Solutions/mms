import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CustomWidget } from "@mms/mod-analytics/frontend/tenant/lib/pinnedWidgetTypes";
import type { ReportCollectionsSnapshot } from "@mms/mod-analytics/frontend/tenant/lib/useReportCollections";
import { CustomWidgetComfortableLayout } from "@mms/mod-analytics/frontend/tenant/components/pinnedWidgets/CustomWidgetComfortableLayout";

vi.mock("@mms/mod-analytics/frontend/tenant/host/reportLibs", () => ({
  resolveWidgetTitle: () => "Active Students",
}));
vi.mock("@mms/mod-analytics/frontend/tenant/host/dashboardWidgets", () => ({
  isComposedWidgetType: () => false,
}));
vi.mock("@mms/mod-analytics/frontend/tenant/host/ComposedDashboardWidget", () => ({
  ComposedDashboardWidget: () => null,
}));
vi.mock(
  "@mms/mod-analytics/frontend/tenant/components/pinnedWidgets/customWidgetLayoutHelpers",
  () => ({ getWidgetSubtitle: () => "Count" }),
);
vi.mock("@mms/mod-analytics/frontend/tenant/lib/pinnedWidgetTypes", () => ({
  COLOR_MAP: { emerald: { bar: "", glow: "", bg: "", text: "", ring: "" } },
  ICONS_LIST: {},
}));
vi.mock("@mms/fe-core/tenant", () => ({ useReducedMotion: () => true }));

const widget = { id: "w-1", collection: "students", color: "emerald" } as unknown as CustomWidget;

let root: Root;
let container: HTMLDivElement;

function renderWidget(type: string, onMetricClick?: (widget: CustomWidget) => void) {
  const onSwitchToggle = vi.fn();
  act(() =>
    root.render(
      <CustomWidgetComfortableLayout
        widget={widget}
        collections={{} as ReportCollectionsSnapshot}
        resolvedWidgetType={type}
        computedCard={null}
        formattedValue="20"
        value={20}
        colorHex="currentColor"
        alertScheme={null}
        isAlert={false}
        isSwitchOn={false}
        switchLabel="Unlocked"
        isEditMode={false}
        onSwitchToggle={onSwitchToggle}
        onMetricClick={onMetricClick}
        t={((key: string) => key) as never}
      />,
    ),
  );
  return { onSwitchToggle };
}

describe("CustomWidgetComfortableLayout click affordance", () => {
  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it.each(["kpi", "progress"])("opens the records when a %s widget is clicked", (type) => {
    const onMetricClick = vi.fn();
    renderWidget(type, onMetricClick);

    const button = container.querySelector("button");
    expect(button?.getAttribute("aria-label")).toContain("reports.widgets.records");
    act(() => button?.click());

    expect(onMetricClick).toHaveBeenCalledExactlyOnceWith(widget);
  });

  it("shows no button and no click hint when there is nothing to open", () => {
    renderWidget("kpi");

    expect(container.querySelector("button")).toBeNull();
    expect(container.textContent).not.toContain("reports.widgets.clickToViewRecords");
  });

  it("keeps the switch as the only control on a switch widget", () => {
    const onMetricClick = vi.fn();
    const { onSwitchToggle } = renderWidget("switch", onMetricClick);

    expect(container.querySelectorAll("button:not([role=switch])")).toHaveLength(0);
    const toggle = container.querySelector<HTMLElement>("[role=switch]");
    expect(toggle?.getAttribute("aria-label")).toBe("Unlocked");
    act(() => toggle?.click());

    expect(onSwitchToggle).toHaveBeenCalledOnce();
    expect(onMetricClick).not.toHaveBeenCalled();
  });
});
