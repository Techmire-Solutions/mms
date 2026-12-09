import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

const { contractListMock } = vi.hoisted(() => ({ contractListMock: vi.fn() }));

vi.mock("./useContactsQueries.js", () => ({
  useContactsContractList: (...args: unknown[]) => contractListMock(...args),
}));

vi.mock("./useContactsDirectoryLinks.js", () => ({
  useContactsDirectoryLinks: () => [],
}));

import { useContactsDirectory } from "./useContactsDirectory.js";

// `act()` only flushes React's work queue when the environment is told it is a
// test renderer; without this the effect under test never commits.
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Directory = ReturnType<typeof useContactsDirectory>;

function listResponse(page: number, total: number, limit: number, contacts: unknown[] = []) {
  return {
    data: { status: 200, body: { contacts, total, page, limit, hasMore: page * limit < total } },
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  };
}

/**
 * X-02 parity: deleting the last row of a page must not strand the operator on an
 * out-of-range page — the directory falls back to the last page that still has rows.
 */
describe("useContactsDirectory empty-page clamp", () => {
  let container: HTMLDivElement;
  let root: Root;
  let directory: Directory;

  function renderDirectory(): void {
    function TestComponent() {
      directory = useContactsDirectory({
        effectiveTab: "work",
        setActiveTab: () => undefined,
        editContact: null,
        viewContact: null,
      });
      return null;
    }
    act(() => {
      root.render(
        <MemoryRouter initialEntries={["/contacts"]}>
          <TestComponent />
        </MemoryRouter>,
      );
    });
  }

  beforeEach(() => {
    contractListMock.mockReset();
    contractListMock.mockReturnValue(listResponse(1, 50, 25));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    renderDirectory();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("falls back to the last page with rows when the current page emptied", () => {
    // 50 rows / 25 per page → the last page is 2, so an empty page 3 clamps to 2.
    act(() => directory.setListPage(3));

    expect(directory.listPage).toBe(2);
  });

  it("returns to page 1 when the whole directory is empty", () => {
    contractListMock.mockReturnValue(listResponse(4, 0, 25));
    act(() => directory.setListPage(4));

    expect(directory.listPage).toBe(1);
  });

  it("leaves an in-range page alone", () => {
    contractListMock.mockReturnValue(listResponse(2, 50, 25, [{ id: "c-1" }]));
    act(() => directory.setListPage(2));

    expect(directory.listPage).toBe(2);
  });
});
