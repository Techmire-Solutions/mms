import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CustomWidget } from "../../lib/pinnedWidgetTypes";
import { WidgetDrilldownDrawer } from "./WidgetDrilldownDrawer";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../../host/reportLibs", () => ({
  resolveWidgetTitle: () => "Attendance",
}));

vi.mock("./useWidgetDrilldownModal", () => ({
  useWidgetDrilldownModal: () => ({
    t: (key: string) => key,
    searchQuery: "",
    currentPage: 1,
    setCurrentPage: vi.fn(),
    handleSearchChange: vi.fn(),
    paginatedItems: [],
    filteredItems: [],
    totalPages: 1,
    studentNameMap: new Map(),
    handleToggleStatus: vi.fn(),
    handleDeleteDist: vi.fn(),
  }),
}));

vi.mock("@mms/fe-core/components/DetailDrawerShell", () => ({
  DetailDrawerShell: ({
    open,
    title,
    subtitle,
    headerExtra,
    footer,
    children,
  }: {
    open?: boolean;
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    headerExtra?: React.ReactNode;
    footer?: React.ReactNode;
    children?: React.ReactNode;
  }) =>
    open ? (
      <div data-testid="detail-drawer">
        <h2>{title}</h2>
        <h3>{subtitle}</h3>
        <div data-testid="drawer-extra">{headerExtra}</div>
        <div>{children}</div>
        <div data-testid="drawer-footer">{footer}</div>
      </div>
    ) : null,
}));

vi.mock("@mms/fe-core/components/SearchBar", () => ({ SearchBar: () => null }));
vi.mock("@mms/fe-core/components/ListPagination", () => ({ ListPagination: () => null }));
vi.mock("./WidgetDrilldownModalRecords", () => ({
  WidgetDrilldownModalRecords: () => <div data-testid="drilldown-records" />,
}));

const widget = { id: "w-1", collection: "attendance", title: "Today" } as unknown as CustomWidget;

describe("WidgetDrilldownDrawer", () => {
  it("renders the drilldown content inside the shared detail drawer", () => {
    const html = renderToStaticMarkup(<WidgetDrilldownDrawer widget={widget} onClose={vi.fn()} />);

    expect(html).toContain('data-testid="detail-drawer"');
    expect(html).toContain("reports.widgets.records");
    expect(html).toContain("reports.widgets.drilldownTitle");
    expect(html).toContain("reports.widgets.foundCount");
    expect(html).toContain("reports.widgets.noRecords");
  });
});
