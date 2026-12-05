import { beforeEach, describe, expect, it, vi } from "vitest";
import { areDashboardWidgetsDuplicate } from "@mms/contracts";

const { getObject, saveObject, readObjectLocal } = vi.hoisted(() => ({
  getObject: vi.fn(),
  saveObject: vi.fn(),
  readObjectLocal: vi.fn(),
}));

vi.mock("../host/reportLibs", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  getObject,
  saveObject,
  readObjectLocal,
}));

import {
  buildDefaultCustomWidgets,
  getOrInitializeCustomWidgets,
  peekSeedWidgets,
} from "./widgetDefaultsStore";

describe("getOrInitializeCustomWidgets", () => {
  beforeEach(() => {
    getObject.mockReset();
    saveObject.mockReset();
    readObjectLocal.mockReset();
  });

  it("repairs title-cased behavior fields on legacy seeded widgets", () => {
    getObject.mockReturnValue([
      {
        id: "def-card-admin-students",
        title: "",
        category: "Students",
        collection: "Students",
        widgetType: "Card",
        operation: "Count",
        role: "Admin",
        color: "Emerald",
        isPinnedToDashboard: false,
      },
      {
        id: "def-card-admin-fees",
        title: "",
        category: "Financial",
        collection: "Finance_invoices",
        widgetType: "Card",
        operation: "Sum",
        role: "Admin",
        targetField: "Paidamt",
        filterField: "Status",
        filterOperator: "Equals",
        filterValue: "Paid",
        color: "Emerald",
        isPinnedToDashboard: false,
      },
    ]);

    const widgets = getOrInitializeCustomWidgets();
    const studentsCard = widgets.find((widget: any) => widget.id === "def-card-admin-students");
    const feesCard = widgets.find((widget: any) => widget.id === "def-card-admin-fees");

    expect(studentsCard).toMatchObject({
      category: "students",
      collection: "students",
      widgetType: "card",
      operation: "count",
      role: "admin",
    });
    expect(feesCard).toMatchObject({
      collection: "finance_invoices",
      operation: "sum",
      targetField: "paidAmt",
      filterField: "status",
      filterOperator: "equals",
      filterValue: "paid",
    });
    expect(saveObject).toHaveBeenCalledWith("kpi_custom_widgets", widgets);
  });
});

describe("buildDefaultCustomWidgets", () => {
  it("returns the seeded default set across categories", () => {
    const widgets = buildDefaultCustomWidgets();
    expect(widgets.length).toBeGreaterThan(0);
    expect(widgets.some((w) => w.id === "def-card-admin-students")).toBe(true);
  });

  it("never seeds two functionally identical widgets", () => {
    // The server rejects a whole batch when two entries share a configuration
    // (`PUT /api/dashboard/widgets` → 400 duplicate). That made the one-time
    // local→server seed fail on every fresh workspace, leaving the dashboard
    // with no metric cards at all.
    const widgets = buildDefaultCustomWidgets();
    const duplicates = widgets.flatMap((widget, index) =>
      widgets
        .slice(0, index)
        .filter((earlier) => areDashboardWidgetsDuplicate(widget, earlier))
        .map((earlier) => `${earlier.id} ↔ ${widget.id}`),
    );

    expect(duplicates).toEqual([]);
  });
});

describe("peekSeedWidgets", () => {
  it("falls back to the current defaults when the legacy blob read throws", () => {
    readObjectLocal.mockImplementation(() => {
      throw new Error("storage unavailable");
    });

    const widgets = peekSeedWidgets();

    expect(widgets.length).toBeGreaterThan(0);
    expect(widgets.some((w) => w.id === "def-card-admin-students")).toBe(true);
  });
});
