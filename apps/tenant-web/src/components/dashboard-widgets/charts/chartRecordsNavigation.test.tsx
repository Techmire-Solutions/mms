import { act, cloneElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRecentMonthsList } from "@mms/contracts";
import { ROUTES } from "@mms/fe-core/config/routes";
import { AttendanceChart } from "./AttendanceChart";
import EnrollmentChart from "./EnrollmentChart";

const state = vi.hoisted(() => ({
  chartType: "area",
  attendance: [] as unknown[],
  trends: [] as Array<{ monthKey: string; students: number }>,
}));

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("@/tenant/hooks/collections/attendance", () => ({
  useAttendanceRecordsCollection: () => state.attendance,
}));
vi.mock("@/tenant/hooks/collections/enrollments", () => ({
  useEnrollmentsReportAggregates: () => ({ data: { cumulativeTrends: state.trends } }),
}));
vi.mock("@/components/dashboard-widgets/useBrandedDashboardChartColors", () => ({
  useBrandedDashboardChartColors: () => ({
    attendance: { brand: "currentColor" },
    enrollment: {
      brand: { stroke: "currentColor", fill: "none", stop: "currentColor", bg: "", text: "" },
    },
  }),
}));
vi.mock("@/lib/contexts/BrandingPaletteContext", () => ({
  useBrandPalette: () => ({ primary: "red", secondary: "green", charts: ["blue"] }),
}));
vi.mock("@/hooks/useDashboardConfig", () => ({
  useDashboardConfig: () => ({
    attendanceChartType: state.chartType,
    attendanceChartColor: "semantic",
    enrollmentChartType: state.chartType,
    enrollmentChartColor: "brand",
    enrollmentChartPeriod: 6,
    updatePref: vi.fn(),
  }),
}));
vi.mock("@/components/dashboard-widgets/charts/ChartPrefsControlGroup", () => ({
  ChartPrefsControlGroup: () => <div data-testid="prefs" />,
}));
// jsdom has no layout, so give the plot a fixed size instead of a measured one.
vi.mock("@mms/ui/app/SafeResponsiveContainer", () => ({
  SafeResponsiveContainer: ({ children }: { children: ReactElement<Record<string, unknown>> }) =>
    cloneElement(children, { width: 400, height: 200 }),
}));

describe("dashboard chart records navigation", () => {
  let root: Root;
  let container: HTMLDivElement;
  let path = "";

  function Path() {
    path = useLocation().pathname;
    return null;
  }

  function renderChart(chart: ReactElement): void {
    act(() =>
      root.render(
        <MemoryRouter>
          {chart}
          <Path />
        </MemoryRouter>,
      ),
    );
  }

  beforeEach(() => {
    state.chartType = "area";
    state.attendance = [];
    state.trends = [];
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it.each([
    ["attendance", <AttendanceChart key="a" />, ROUTES.attendance],
    ["enrollment", <EnrollmentChart key="e" />, ROUTES.enrollments],
  ])("opens the %s module from View All, even with no data", (_name, chart, route) => {
    renderChart(chart);
    const link = container.querySelector("a");
    expect(link?.textContent).toContain("dashboard.widgets.viewAll");

    act(() => link?.click());

    expect(path).toBe(route);
  });

  it.each([
    ["attendance", <AttendanceChart key="a" isEditMode />],
    ["enrollment", <EnrollmentChart key="e" isEditMode />],
  ])("offers no way out of the %s chart while the dashboard is being edited", (_name, chart) => {
    renderChart(chart);

    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("[data-testid=prefs]")).not.toBeNull();
  });

  it.each([
    ["area", ".recharts-area"],
    ["line", ".recharts-line"],
    ["bar", ".recharts-bar"],
  ])("plots %s data for both charts", (chartType, selector) => {
    state.chartType = chartType;
    const today = new Date().toISOString().slice(0, 10);
    state.attendance = [{ id: "r1", date: today, status: "present", studentId: "s1" }];
    state.trends = getRecentMonthsList(6).map(({ key }, index) => ({
      monthKey: key,
      students: 10 + index * 2,
    }));

    renderChart(
      <>
        <AttendanceChart />
        <EnrollmentChart />
      </>,
    );

    expect(container.querySelectorAll(selector)).toHaveLength(2);
    expect(container.textContent).toContain("+100");
  });

  it("opens Attendance from a click on the plot, but not while editing", () => {
    state.attendance = [{ id: "r1", date: "2026-12-21", status: "present", studentId: "s1" }];
    const clickPlot = () =>
      act(() => {
        container
          .querySelector(".recharts-wrapper")
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });

    renderChart(<AttendanceChart isEditMode />);
    clickPlot();
    expect(path).toBe("/");

    renderChart(<AttendanceChart />);
    clickPlot();
    expect(path).toBe(ROUTES.attendance);
  });
});
