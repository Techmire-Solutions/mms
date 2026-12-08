import { useCallback, useState } from "react";
import { useDebounce } from "@mms/fe-core/hooks";
import { useWorkSelection } from "@mms/fe-core/hooks/useWorkSelection";
import { useDirectoryTrashState } from "@mms/fe-core/lib/useDirectoryTrashState";

/** Sort fields the Users list endpoint accepts (mirrors `USER_SORT_FIELDS` on the server). */
export type UsersSortField = "name" | "email" | "role" | "status" | "lastLogin" | "createdAt";

/** Directory filters, trash, sort, and selection SSOT for Users Work (Students-shaped). */
export function useUsersDirectoryFilters() {
  const [listPage, setListPage] = useState(1);
  const [showDeleted, setShowDeleted] = useDirectoryTrashState();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  // Default ordering matches the server default (`lower(name) asc`), so the header can
  // always show which direction is active.
  const [sortField, setSortField] = useState<UsersSortField>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const { selectedIds, setSelectedIds, clearSelection } = useWorkSelection<string>();

  const handleSort = useCallback(
    (field: UsersSortField) => {
      if (sortField === field) {
        setSortDir((current) => (current === "asc" ? "desc" : "asc"));
        return;
      }
      setSortField(field);
      setSortDir("asc");
    },
    [sortField],
  );

  // Adjust state during render: a filter or sort change returns to page one and
  // clears the selection.
  const filterResetInputs = [
    debouncedSearch,
    roleFilter,
    statusFilter,
    showDeleted,
    sortField,
    sortDir,
  ];
  const [prevFilterResetInputs, setPrevFilterResetInputs] = useState(filterResetInputs);
  if (prevFilterResetInputs.some((value, index) => value !== filterResetInputs[index])) {
    setPrevFilterResetInputs(filterResetInputs);
    setListPage(1);
    setSelectedIds([]);
  }

  const clearFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
  };

  const hasActiveFilters = Boolean(search.trim()) || roleFilter !== "all" || statusFilter !== "all";

  return {
    listPage,
    setListPage,
    showDeleted,
    setShowDeleted,
    search,
    setSearch,
    debouncedSearch,
    roleFilter,
    setRoleFilter,
    statusFilter,
    setStatusFilter,
    sortField,
    sortDir,
    setSortDir,
    handleSort,
    selectedIds,
    setSelectedIds,
    clearFilters,
    clearSelection,
    hasActiveFilters,
  };
}
