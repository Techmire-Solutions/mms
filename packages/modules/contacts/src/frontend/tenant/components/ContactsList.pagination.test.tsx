import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Contact } from "@mms/contracts";
import { ContactsList } from "./ContactsList.js";

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@mms/fe-core/components/ModuleWorkListStateShell", () => ({
  ModuleWorkListStateShell: ({
    children,
    showPagination,
  }: {
    children: ReactNode;
    showPagination?: boolean;
  }) => (
    <div data-testid="state-shell" data-show-pagination={showPagination ? "true" : "false"}>
      {children}
    </div>
  ),
}));

vi.mock("./ContactsListCards.js", () => ({
  default: () => <div data-testid="contacts-cards-mock">ContactsCards</div>,
}));

vi.mock("./ContactsListDesktopTable.js", () => ({
  default: () => <div data-testid="contacts-table-mock">ContactsTable</div>,
}));

const mockContact: Contact = {
  id: "cnt-1",
  firstName: "Farhan",
  lastName: "Ahmad",
  name: "Br. Farhan",
  email: "farhan@example.com",
  phone: "+1 555-0100",
  gender: "male",
  createdAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-01T00:00:00Z",
};

const baseProps = {
  isWorkError: false,
  isWorkLoading: false,
  isWorkFetching: false,
  onRetryWork: vi.fn(),
  workContacts: [mockContact],
  tableColumns: [{ id: "name", key: "name", label: "Name", visible: true }],
  hasActiveFilters: false,
  viewingDeleted: false,
  canWrite: true,
  onClearFilters: vi.fn(),
  viewMode: "table" as const,
  commonDirectoryProps: {} as never,
  tableProps: {} as never,
  useServerWork: true,
  onPageChange: vi.fn(),
};

/**
 * X-02 parity: the pager is gated on the server total, not on the rows of the
 * current page — otherwise deleting a page's last row hides the only way back.
 */
describe("ContactsList pagination gating", () => {
  it("keeps the pager when the server still has rows but the page is empty", () => {
    const html = renderToStaticMarkup(
      <ContactsList
        {...baseProps}
        workContacts={[]}
        workPageData={{ page: 3, total: 50, limit: 25, hasMore: false }}
      />,
    );

    expect(html).toContain('data-show-pagination="true"');
  });

  it("hides the pager when the directory is genuinely empty", () => {
    const html = renderToStaticMarkup(
      <ContactsList
        {...baseProps}
        workContacts={[]}
        workPageData={{ page: 1, total: 0, limit: 25, hasMore: false }}
      />,
    );

    expect(html).toContain('data-show-pagination="false"');
  });

  it("hides the pager when the page data has not loaded yet", () => {
    const html = renderToStaticMarkup(<ContactsList {...baseProps} workContacts={[]} />);

    expect(html).toContain('data-show-pagination="false"');
  });
});
