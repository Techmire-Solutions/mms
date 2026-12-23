import { useCallback, useEffect, useState } from "react";
import { useDebounce } from "@mms/fe-core/hooks";
import { useDirectoryTrashState } from "@mms/fe-core/lib/useDirectoryTrashState";
import { isContactsQuickFilter, type ContactsQuickFilter } from "@mms/contracts";
import {
  CONTACTS_WORK_DRILLDOWN_EVENT,
  consumeContactsWorkDrillDown,
  type ContactsWorkDrillDown,
} from "@mms/mod-contacts/frontend/tenant/lib/contactsWorkDrillDown";
import { toggleIdInSelection, togglePageIdsInSelection } from "@mms/fe-core/lib/directorySelection";

export function useContactsDirectoryFilters({
  setActiveTab,
}: {
  setActiveTab: (tab: string) => void;
  initialViewingDeleted?: boolean;
}) {
  const [initialDrillDown] = useState(() => consumeContactsWorkDrillDown());
  const [viewingDeleted, setViewingDeleted] = useDirectoryTrashState();
  const [listPage, setListPage] = useState(1);
  const [search, setSearch] = useState(() => initialDrillDown?.search || "");
  const debouncedSearch = useDebounce(search, 250);
  const [filterGender, setFilterGender] = useState(() => initialDrillDown?.gender || "");
  const [quickFilter, setQuickFilter] = useState<ContactsQuickFilter>(() =>
    initialDrillDown?.quickFilter && isContactsQuickFilter(initialDrillDown.quickFilter)
      ? initialDrillDown.quickFilter
      : "all",
  );
  const [sortField, setSortField] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<(string | number)[]>([]);

  const currentFilterKey = `${debouncedSearch}|${filterGender}|${quickFilter}|${sortField}|${sortDir}|${viewingDeleted}`;
  const [prevFilterKey, setPrevFilterKey] = useState(currentFilterKey);
  if (prevFilterKey !== currentFilterKey) {
    setPrevFilterKey(currentFilterKey);
    if (listPage !== 1) {
      setListPage(1);
    }
  }

  // Bulk delete/tag/export bind to what the directory shows, so a selection must
  // not outlive the filter/search/sort/page/trash view that produced it — the
  // actions would hit rows the user can no longer see (R4-06, faculty parity).
  // Adjusted during render (React's recommended pattern) rather than in an effect.
  const selectionScopeKey = `${currentFilterKey}|${listPage}`;
  const [prevSelectionScopeKey, setPrevSelectionScopeKey] = useState(selectionScopeKey);
  if (prevSelectionScopeKey !== selectionScopeKey) {
    setPrevSelectionScopeKey(selectionScopeKey);
    if (selected.length > 0) {
      setSelected([]);
    }
  }

  const applyDrillDown = useCallback(
    (filter: ContactsWorkDrillDown) => {
      // Replace, never merge: the directory must show the set the source counted.
      setFilterGender(filter.gender ?? "");
      setSearch(filter.search ?? "");
      setQuickFilter(
        filter.quickFilter && isContactsQuickFilter(filter.quickFilter)
          ? filter.quickFilter
          : "all",
      );
      setViewingDeleted(false);
      setActiveTab("work");
    },
    [setActiveTab, setViewingDeleted],
  );

  useEffect(() => {
    if (initialDrillDown) {
      setActiveTab("work");
    }

    const handler = (event: Event) => {
      // Already applied live: a pending copy would re-filter the next visit.
      consumeContactsWorkDrillDown();
      const detail = (event as CustomEvent<ContactsWorkDrillDown>).detail;
      if (detail) applyDrillDown(detail);
    };
    window.addEventListener(CONTACTS_WORK_DRILLDOWN_EVENT, handler);
    return () => window.removeEventListener(CONTACTS_WORK_DRILLDOWN_EVENT, handler);
  }, [applyDrillDown, initialDrillDown, setActiveTab]);

  const hasActiveFilters = !!(filterGender || search || quickFilter !== "all");
  const activeFilterCount = (filterGender ? 1 : 0) + (quickFilter !== "all" ? 1 : 0);

  // Updaters must stay pure: setting the direction from inside the field updater
  // queued the toggle twice under StrictMode/concurrent replays, so the second
  // header click flipped asc→desc→asc and the list never reversed.
  const handleSort = useCallback(
    (field: string) => {
      if (field === sortField) {
        setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
        return;
      }
      setSortField(field);
      setSortDir("asc");
    },
    [sortField],
  );

  const handleSortDir = useCallback((dir: "asc" | "desc") => {
    setSortDir(dir);
  }, []);

  const handleSelect = useCallback((id: string | number) => {
    setSelected((selectedIds) => toggleIdInSelection(selectedIds, id));
  }, []);

  /** Toggle current-page ids into/out of selection (keeps selections from other pages). */
  const handleSelectAll = useCallback((workContactIds: Array<string | number>) => {
    setSelected((selectedIds) => togglePageIdsInSelection(selectedIds, workContactIds));
  }, []);

  const clearSelection = useCallback(() => {
    setSelected([]);
  }, []);

  const clearFilters = useCallback(() => {
    setFilterGender("");
    setSearch("");
    setQuickFilter("all");
  }, []);

  return {
    viewingDeleted,
    setViewingDeleted,
    listPage,
    setListPage,
    search,
    setSearch,
    debouncedSearch,
    filterGender,
    setFilterGender,
    quickFilter,
    setQuickFilter,
    sortField,
    sortDir,
    selected,
    setSelected,
    hasActiveFilters,
    activeFilterCount,
    handleSort,
    handleSortDir,
    handleSelect,
    handleSelectAll,
    clearFilters,
    clearSelection,
  };
}
