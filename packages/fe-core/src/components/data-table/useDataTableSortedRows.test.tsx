import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { useDataTableSortedRows } from "./useDataTableSortedRows";
import type { DataTableColumn } from "./dataTableTypes";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  fee: number;
  joined?: string;
}

const ROWS: Row[] = [
  { id: "1", name: "Bilal", fee: 300, joined: "2026-03-01" },
  { id: "2", name: "amina", fee: 1200 },
  { id: "3", name: "Zaid", fee: 300, joined: "2025-01-15" },
];

const COLUMNS: DataTableColumn<Row>[] = [
  { id: "name", label: "Name", render: (row) => row.name },
  { id: "fee", label: "Fee", render: (row) => row.fee, searchValue: (row) => row.fee },
];

function sortIds(sortField: string | undefined, sortDir: "asc" | "desc"): string[] {
  let result: string[] = [];
  function Probe() {
    result = useDataTableSortedRows(ROWS, COLUMNS, sortField, sortDir).map((row) => row.id);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  act(() => root.unmount());
  return result;
}

describe("useDataTableSortedRows (TanStack sorted row model)", () => {
  it("keeps source order when no sort field is set", () => {
    expect(sortIds(undefined, "asc")).toEqual(["1", "2", "3"]);
  });

  it("sorts text case-insensitively in both directions", () => {
    expect(sortIds("name", "asc")).toEqual(["2", "1", "3"]);
    expect(sortIds("name", "desc")).toEqual(["3", "1", "2"]);
  });

  it("sorts numbers numerically and keeps ties in source order", () => {
    expect(sortIds("fee", "asc")).toEqual(["1", "3", "2"]);
  });

  it("sorts by a field that is not a visible column, empty values last", () => {
    expect(sortIds("joined", "asc")).toEqual(["3", "1", "2"]);
  });
});
