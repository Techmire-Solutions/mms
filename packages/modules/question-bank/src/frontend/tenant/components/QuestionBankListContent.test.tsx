import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QuestionBankListContent } from "./QuestionBankListContent";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const filters = {
  listPage: 1,
  setListPage: vi.fn(),
  pageQuestions: [],
  pageQuery: { isError: false, isPending: false, isFetching: false, refetch: vi.fn() },
  serverTotal: 0,
  serverPage: 1,
  serverLimit: 25,
  serverHasMore: false,
} as never;

const controller = {
  allVisibleSelected: false,
  someVisibleSelected: false,
  handleToggleSelectAll: vi.fn(),
  setPendingTrashId: vi.fn(),
  openEditQuestion: vi.fn(),
  columnVisible: () => true,
  listMetaFields: [],
  showSourceCitation: false,
  difficultyConfig: {},
  typeConfig: {},
} as never;

const t = ((key: string) => key) as never;

function render(canWrite: boolean): string {
  return renderToStaticMarkup(
    <QuestionBankListContent
      viewMode="table"
      config={{} as never}
      filters={filters}
      controller={controller}
      selectedIds={[]}
      canWrite={canWrite}
      canDelete={false}
      showDeleted={false}
      onAddQuestion={vi.fn()}
      t={t}
    />,
  );
}

describe("QuestionBankListContent empty state", () => {
  it("offers a create action for writers", () => {
    expect(render(true)).toContain("questionBank.createQuestion");
  });

  it("does not offer a write action to read-only users", () => {
    expect(render(false)).not.toContain("questionBank.createQuestion");
  });
});
