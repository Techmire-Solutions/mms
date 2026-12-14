import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionsListDesktopTable } from "./SessionsListDesktopTable";

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@mms/fe-core/components/WorkBatchTable", () => ({
  WorkBatchTable: ({ caption }: { caption?: string }) => (
    <div data-testid="work-table" data-caption={caption} />
  ),
}));

const columnLayout = {
  getColumnWidth: () => undefined,
  setColumnWidth: vi.fn(),
  columnRegistry: [],
};

describe("SessionsListDesktopTable", () => {
  it("labels the table with the tenant session term", () => {
    const html = renderToStaticMarkup(
      <SessionsListDesktopTable
        sessions={[]}
        showDeleted={false}
        canDelete={false}
        canSelectSessions={false}
        selectedIds={[]}
        allVisibleSelected={false}
        someVisibleSelected={false}
        isColumnVisible={() => true}
        sortField="name"
        sortDir="asc"
        columnLayout={columnLayout}
        statusConfig={{}}
        typeConfig={{}}
        onOpenDetail={vi.fn()}
        onSort={vi.fn()}
        onToggleSelectAll={vi.fn()}
        onToggleSelectedSession={vi.fn()}
        onRequestDelete={vi.fn()}
        onRestore={vi.fn()}
      />,
    );

    expect(html).toContain('data-caption="academicTerms.session.plural"');
  });
});
