import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { useUsersDirectoryFilters, type UsersSortField } from "./useUsersDirectoryFilters";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The trash state is URL-backed (needs a Router); this hook test only exercises sorting.
vi.mock("@mms/fe-core/lib/useDirectoryTrashState", async () => {
  const { useState } = await import("react");
  return { useDirectoryTrashState: () => useState(false) };
});

function renderFilters() {
  let result!: ReturnType<typeof useUsersDirectoryFilters>;
  const container = document.createElement("div");
  const root = createRoot(container);

  function TestComponent() {
    result = useUsersDirectoryFilters();
    return null;
  }

  act(() => {
    root.render(<TestComponent />);
  });

  return {
    get: () => result,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe("useUsersDirectoryFilters sorting", () => {
  it("defaults to the server default ordering (name ascending)", () => {
    const harness = renderFilters();
    expect(harness.get().sortField).toBe("name");
    expect(harness.get().sortDir).toBe("asc");
    harness.unmount();
  });

  it("reverses direction when the active field is selected again", () => {
    const harness = renderFilters();
    act(() => harness.get().handleSort("name"));
    expect(harness.get().sortDir).toBe("desc");
    act(() => harness.get().handleSort("name"));
    expect(harness.get().sortDir).toBe("asc");
    harness.unmount();
  });

  it("switches to a new field in ascending order", () => {
    const harness = renderFilters();
    const next: UsersSortField = "lastLogin";
    act(() => harness.get().handleSort(next));
    expect(harness.get().sortField).toBe("lastLogin");
    expect(harness.get().sortDir).toBe("asc");
    harness.unmount();
  });

  it("resets to page one and clears the selection when the sort changes", () => {
    const harness = renderFilters();
    act(() => harness.get().setListPage(3));
    act(() => harness.get().setSelectedIds(["u1"]));
    act(() => harness.get().handleSort("email"));
    expect(harness.get().listPage).toBe(1);
    expect(harness.get().selectedIds).toEqual([]);
    harness.unmount();
  });
});
