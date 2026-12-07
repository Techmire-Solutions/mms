import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DataTableFiltersMenu } from "./DataTableFiltersMenu";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@mms/ui/app/ModuleFiltersMenuButton", () => ({
  ModuleFilterDropdown: ({ children, label }: { children: React.ReactNode; label: string }) => (
    <div data-testid="filters-menu">
      <span>{label}</span>
      {children}
    </div>
  ),
  ModuleFilterCheckboxGroup: ({ label }: { label: string }) => <div>{label}</div>,
  ModuleFilterDivider: () => <hr />,
}));

interface Row {
  id: string;
  status: string;
}

describe("DataTableFiltersMenu", () => {
  const baseProps = {
    selection: {},
    activeCount: 0,
    onToggle: vi.fn(),
    onClear: vi.fn(),
  };

  it("renders the filter-only panel even when there are no facets", () => {
    const html = renderToStaticMarkup(
      <DataTableFiltersMenu<Row>
        {...baseProps}
        filters={[]}
        filterPanel={<div data-testid="filter-panel">Date range</div>}
      />,
    );

    expect(html).toContain('data-testid="filters-menu"');
    expect(html).toContain('data-testid="filter-panel"');
  });

  it("renders nothing when there are neither facets nor a filter panel", () => {
    const html = renderToStaticMarkup(<DataTableFiltersMenu<Row> {...baseProps} filters={[]} />);

    expect(html).toBe("");
  });

  it("renders facets plus the filter-only panel", () => {
    const html = renderToStaticMarkup(
      <DataTableFiltersMenu<Row>
        {...baseProps}
        filters={[
          {
            id: "status",
            label: "Status",
            options: [{ value: "active", label: "Active" }],
            getValue: (row) => row.status,
          },
        ]}
        filterPanel={<div data-testid="filter-panel">Date range</div>}
      />,
    );

    expect(html).toContain("Status");
    expect(html).toContain('data-testid="filter-panel"');
  });
});
