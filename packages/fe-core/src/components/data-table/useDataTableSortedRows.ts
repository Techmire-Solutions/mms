import { useMemo } from "react";
import type { RowData, SortingState } from "@tanstack/react-table";
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef as ColumnDef,
} from "@tanstack/react-table/legacy";
import type { DataTableColumn } from "./dataTableTypes";
import { compareSearchValues, defaultSearchValue } from "./dataTableUtils";

/**
 * Sorts DataTable rows through the TanStack Table sorted row model. The MMS
 * comparator (numbers numeric, text locale-aware and case-insensitive, empty
 * values last) is the `sortFn`; TanStack breaks ties by source index, so the
 * sort stays stable. A sort field that is not a visible column still sorts by
 * the row's own field, as before.
 */
export function useDataTableSortedRows<TData extends RowData>(
  rows: readonly TData[],
  visibleColumns: readonly DataTableColumn<TData>[],
  sortField: string | undefined,
  sortDir: "asc" | "desc",
): TData[] {
  const columns = useMemo<ColumnDef<TData>[]>(() => {
    const defs: ColumnDef<TData>[] = visibleColumns.map((column) => {
      const key = column.sortField || column.id;
      const valueOf = (row: TData) =>
        column.searchValue ? column.searchValue(row) : defaultSearchValue(row, key);
      return {
        id: key,
        // The row itself is never undefined, so TanStack's undefined handling stays out of it.
        accessorFn: (row) => row,
        sortFn: (a, b) => compareSearchValues(valueOf(a.original), valueOf(b.original)),
      };
    });
    if (sortField && !defs.some((def) => def.id === sortField)) {
      defs.push({
        id: sortField,
        accessorFn: (row) => row,
        sortFn: (a, b) =>
          compareSearchValues(
            defaultSearchValue(a.original, sortField),
            defaultSearchValue(b.original, sortField),
          ),
      });
    }
    return defs;
  }, [visibleColumns, sortField]);

  const sorting = useMemo<SortingState>(
    () => (sortField ? [{ id: sortField, desc: sortDir === "desc" }] : []),
    [sortField, sortDir],
  );

  const table = useLegacyTable<TData>({
    data: rows as TData[],
    columns,
    state: { sorting },
    enableMultiSort: false,
    manualFiltering: true,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rowModel = table.getRowModel();
  return useMemo(() => rowModel.rows.map((row) => row.original), [rowModel]);
}
