import { useCallback, useDeferredValue, useMemo, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import { useModuleColumnLayout } from "@mms/fe-core/hooks/useModuleColumnLayout";
import { useWorkDirectoryViewMode, type WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import type {
  DataTableColumn,
  DataTableColumnLayout,
  DataTableFilter,
  DataTableFilterSelection,
} from "./dataTableTypes";
import {
  buildDataTableRegistry,
  countActiveFilters,
  filterDataTableRows,
  resolveVisibleColumns,
} from "./dataTableUtils";
import { useDataTableSortedRows } from "./useDataTableSortedRows";

export interface UseDataTableStateOptions<TData extends RowData> {
  tableId: string;
  data: readonly TData[];
  columns: readonly DataTableColumn<TData>[];
  filters?: readonly DataTableFilter<TData>[];
  defaultViewMode?: WorkDirectoryViewMode;
  columnLayout?: DataTableColumnLayout;
}

const NO_FILTERS: readonly never[] = [];

/** Client-side search, facet filters, view mode, and persisted column layout for {@link DataTable}. */
export function useDataTableState<TData extends RowData>({
  tableId,
  data,
  columns,
  filters = NO_FILTERS,
  defaultViewMode,
  columnLayout,
}: UseDataTableStateOptions<TData>) {
  const [search, setSearch] = useState("");
  const [filterSelection, setFilterSelection] = useState<DataTableFilterSelection>({});
  const { viewMode, setViewMode } = useWorkDirectoryViewMode(defaultViewMode);

  const tenantRegistry = useMemo(() => buildDataTableRegistry(columns), [columns]);
  const ownLayout = useModuleColumnLayout({ moduleId: tableId, tenantRegistry });
  const layout = columnLayout ?? ownLayout;

  const visibleColumns = useMemo(
    () => resolveVisibleColumns(columns, layout.columnRegistry),
    [columns, layout.columnRegistry],
  );

  const [sortField, setSortField] = useState<string | undefined>();
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const handleSort = useCallback((field: string) => {
    setSortField((prev) => {
      if (prev === field) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return field;
      }
      setSortDir("asc");
      return field;
    });
  }, []);

  // The input stays responsive while filtering runs at transition priority: typing
  // in a multi-thousand-row directory is the common long-task path here.
  const deferredSearch = useDeferredValue(search);

  const filteredRows = useMemo(
    () => filterDataTableRows(data, visibleColumns, deferredSearch, filters, filterSelection),
    [data, visibleColumns, deferredSearch, filters, filterSelection],
  );

  const rows = useDataTableSortedRows(filteredRows, visibleColumns, sortField, sortDir);

  const toggleFilterValue = useCallback((filterId: string, value: string) => {
    setFilterSelection((prev) => {
      const current = prev[filterId] ?? [];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return { ...prev, [filterId]: next };
    });
  }, []);

  const activeFilterCount = countActiveFilters(filterSelection);

  const clearFilters = useCallback(() => {
    setFilterSelection({});
    setSearch("");
  }, []);

  return {
    search,
    setSearch,
    filterSelection,
    toggleFilterValue,
    activeFilterCount,
    hasActiveFilters: activeFilterCount > 0 || search.trim().length > 0,
    clearFilters,
    viewMode,
    setViewMode,
    visibleColumns,
    rows,
    sortField,
    sortDir,
    handleSort,
    layout,
  };
}
