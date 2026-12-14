import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionsListFilters } from "./SessionsListFilters";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

/**
 * Gold-standard regression: the Sessions header is the project reference. It must render
 * Search · Filters · Show Deleted | View toggle · Columns and nothing else.
 */
describe("SessionsListFilters — gold-standard table header reference", () => {
  const renderHeader = (
    overrides: Partial<React.ComponentProps<typeof SessionsListFilters>> = {},
  ) =>
    renderToStaticMarkup(
      <SessionsListFilters
        search=""
        onSearchChange={vi.fn()}
        filterStatus={[]}
        filterType={[]}
        statusOptions={[]}
        typeOptions={[]}
        statusLabels={{}}
        typeLabels={{}}
        activeFilterCount={0}
        viewMode="table"
        onViewModeChange={vi.fn()}
        columnLayout={{
          columnRegistry: [{ key: "name", label: "Name", enabled: true, order: 0, fixed: true }],
          updateUserColumnLayout: vi.fn(),
        }}
        canDelete
        showDeleted={false}
        onStatusFilterToggle={vi.fn()}
        onTypeFilterToggle={vi.fn()}
        onClearFilters={vi.fn()}
        onToggleDeleted={vi.fn()}
        {...overrides}
      />,
    );

  it("renders exactly the gold controls in the reference order", () => {
    const html = renderHeader();

    const order = [
      html.indexOf('placeholder="sessions.searchPlaceholder"'),
      html.indexOf("sessions.filters"),
      html.indexOf("sessions.showDeleted"),
      html.indexOf("common.viewMode.group"),
      html.indexOf("common.columns.trigger"),
    ];
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
  });

  it("labels the toolbar region with the tenant session term", () => {
    const html = renderHeader();

    expect(html).toContain('aria-label="academicTerms.session.plural"');
  });

  it("renders no IO chrome (Add/Import/Export/Refresh/density) in the header", () => {
    const html = renderHeader();

    for (const banned of [
      "sessions.action.new",
      "common.export",
      "common.import",
      "common.refresh",
      "density",
    ]) {
      expect(html).not.toContain(banned);
    }
  });

  it("swaps the trash label in trash mode without adding controls", () => {
    const html = renderHeader({ showDeleted: true });

    expect(html).toContain("sessions.showActive");
    expect(html).not.toContain("sessions.showDeleted");
  });
});
