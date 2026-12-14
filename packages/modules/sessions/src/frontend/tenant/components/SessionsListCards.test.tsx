import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionsListCards } from "./SessionsListCards";

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../hooks/useSessionTerm", () => ({
  useSessionTerms: () => ({ singular: "Academic Year", plural: "Academic Years" }),
}));
vi.mock("@mms/fe-core/tenant", () => ({ useReducedMotion: () => true }));
vi.mock("@mms/fe-core/components/ModuleDirectoryCards", () => ({
  ModuleDirectoryCards: () => <div data-testid="cards" />,
}));
vi.mock("./SessionCard", () => ({ SessionCard: () => <div /> }));

describe("SessionsListCards", () => {
  it("labels the cards region with the tenant session term", () => {
    const html = renderToStaticMarkup(
      <SessionsListCards
        sessions={[]}
        showDeleted={false}
        canDelete={false}
        canSelectSessions={false}
        selectedIds={[]}
        allVisibleSelected={false}
        someVisibleSelected={false}
        isColumnVisible={() => true}
        columnRegistry={[]}
        statusConfig={{}}
        typeConfig={{}}
        onOpenDetail={vi.fn()}
        onRequestDelete={vi.fn()}
        onRestore={vi.fn()}
        onToggleSelectAll={vi.fn()}
        onToggleSelectedSession={vi.fn()}
      />,
    );

    expect(html).toContain('aria-label="Academic Years"');
  });
});
