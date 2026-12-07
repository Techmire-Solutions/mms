import React from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import {
  ModuleFilterDivider,
  ModuleFilterDropdown,
  ModuleFilterRadioGroup,
} from "@mms/ui/app/ModuleFiltersMenuButton";
import type {
  WorkspaceSortDirection,
  WorkspaceSortField,
} from "@/platform/features/workspaces/lib/platformWorkspaceListData";
import { toColumnCustomizer, type DataTableColumnLayout } from "@mms/fe-core/components/data-table";

export interface PlatformWorkspaceToolbarProps {
  shownCount: number;
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  search: string;
  onSearchChange: (search: string) => void;
  isSearching: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  viewMode: "table" | "cards";
  onViewModeChange: (viewMode: "table" | "cards") => void;
  statusFilter: "all" | "active" | "inactive";
  onStatusFilterChange: (status: "all" | "active" | "inactive") => void;
  sortField: WorkspaceSortField;
  sortDirection: WorkspaceSortDirection;
  onToggleSort: (field: WorkspaceSortField) => void;
  columnLayout?: DataTableColumnLayout;
}

/**
 * Platform workspaces table header — gold-standard controls only.
 * Refresh/Export live in the section header above the table (they depend on the
 * list-local filtered rows); status and sort live in the Filters menu.
 */
export function PlatformWorkspaceToolbar({
  shownCount,
  totalCount,
  activeCount,
  inactiveCount,
  search,
  onSearchChange,
  isSearching,
  hasActiveFilters,
  onClearFilters,
  viewMode,
  onViewModeChange,
  statusFilter,
  onStatusFilterChange,
  sortField,
  onToggleSort,
  columnLayout,
}: PlatformWorkspaceToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  const sortOptions: Array<{ value: WorkspaceSortField; label: string }> = [
    { value: "name", label: t("platform.sort.name") },
    { value: "subdomain", label: t("platform.sort.subdomain") },
    { value: "createdAt", label: t("platform.sort.createdAt") },
    { value: "status", label: t("platform.sort.status") },
  ];

  return (
    <ModuleWorkToolbar
      regionLabel={t("platform.manageMadrasas")}
      shownCountLabel={t("platform.shownCountOfTotal", { shown: shownCount, total: totalCount })}
      search={search}
      onSearchChange={onSearchChange}
      searchPlaceholder={t("common.search")}
      searchId="platform-workspaces-search"
      // The platform console wires no `/` focus shortcut.
      searchShortcutHint={false}
      isSearching={isSearching}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      clearFiltersLabel={t("common.clearFilters")}
      filterButton={
        <ModuleFilterDropdown
          label={t("common.filters")}
          activeCount={Number(statusFilter !== "all")}
          clearLabel={t("common.clearFilters")}
          onClear={onClearFilters}
        >
          <ModuleFilterRadioGroup
            label={t("platform.filterAll")}
            options={[
              { value: "all", label: `${t("platform.filterAll")} (${totalCount})` },
              { value: "active", label: `${t("platform.workspaceActive")} (${activeCount})` },
              { value: "inactive", label: `${t("platform.workspaceInactive")} (${inactiveCount})` },
            ]}
            value={statusFilter}
            onValueChange={(value) => onStatusFilterChange(value as "all" | "active" | "inactive")}
          />
          <ModuleFilterDivider />
          <ModuleFilterRadioGroup
            label={t("platform.sort.sortBy")}
            options={sortOptions}
            value={sortField}
            onValueChange={(value) => onToggleSort(value as WorkspaceSortField)}
          />
        </ModuleFilterDropdown>
      }
      viewModeToggle={{
        viewMode,
        onViewModeChange,
      }}
      columnCustomizer={toColumnCustomizer(columnLayout)}
    />
  );
}
