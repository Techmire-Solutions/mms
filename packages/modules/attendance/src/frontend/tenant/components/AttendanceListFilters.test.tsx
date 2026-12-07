import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AttendanceListFilters } from "./AttendanceListFilters";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@mms/fe-core/components/ModuleWorkToolbar", () => ({
  ModuleWorkToolbar: ({
    filterButton,
    filterChips,
  }: {
    filterButton?: React.ReactNode;
    filterChips?: React.ReactNode;
  }) => (
    <div data-testid="module-toolbar">
      {filterButton}
      {filterChips}
    </div>
  ),
}));

vi.mock("./AttendanceFiltersMenuButton", () => ({
  AttendanceFiltersMenuButton: () => <div data-testid="filter-button">Filter Button</div>,
}));

vi.mock("@mms/fe-core/components/DateRangeFilterBar", () => ({
  DateRangeFilterBar: () => <div data-testid="date-filter">Date Filter</div>,
}));

vi.mock("@mms/fe-core/components/FilterChips", () => ({
  FilterChips: () => <div data-testid="filter-chips">Filter Chips</div>,
}));

describe("AttendanceListFilters Component", () => {
  it("keeps the gold header: filters menu + chips only (no inline date bar)", () => {
    const html = renderToStaticMarkup(
      <AttendanceListFilters
        viewMode="table"
        onViewModeChange={vi.fn()}
        search=""
        handleSearchChange={vi.fn()}
        statusFilter="all"
        setStatusFilter={vi.fn()}
        statuses={[]}
        statusLabel={() => ""}
        dateFrom=""
        setDateFrom={vi.fn()}
        dateTo=""
        setDateTo={vi.fn()}
        setPage={vi.fn()}
      />,
    );

    expect(html).toContain("Filter Button");
    expect(html).toContain("Filter Chips");
    // The date range now lives inside the Filters menu, not as a toolbar row.
    expect(html).not.toContain("Date Filter");
  });
});
