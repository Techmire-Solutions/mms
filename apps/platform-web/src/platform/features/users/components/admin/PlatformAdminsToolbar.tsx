import React from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import { ModuleFilterDropdown, ModuleFilterRadioGroup } from "@mms/ui/app/ModuleFiltersMenuButton";
import type { AdminRoleFilter } from "@/platform/features/users/components/PlatformAdminsList";
import { toColumnCustomizer, type DataTableColumnLayout } from "@mms/fe-core/components/data-table";

export interface PlatformAdminsToolbarProps {
  shownCount: number;
  totalCount: number;
  superUserCount: number;
  adminCount: number;
  search: string;
  onSearchChange: (search: string) => void;
  isSearching?: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  roleFilter: AdminRoleFilter;
  onRoleFilterChange: (role: AdminRoleFilter) => void;
  viewMode: "table" | "cards";
  onViewModeChange: (viewMode: "table" | "cards") => void;
  columnLayout?: DataTableColumnLayout;
}

/**
 * Platform admins table header — gold-standard controls only.
 * Export lives in the page header; the role facet lives in the Filters menu.
 */
export function PlatformAdminsToolbar({
  shownCount,
  totalCount,
  superUserCount,
  adminCount,
  search,
  onSearchChange,
  isSearching = false,
  hasActiveFilters,
  onClearFilters,
  roleFilter,
  onRoleFilterChange,
  viewMode,
  onViewModeChange,
  columnLayout,
}: PlatformAdminsToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  const roleOptions = [
    { value: "all", label: `${t("platform.roleAll")} (${totalCount})` },
    { value: "super_user", label: `${t("platform.roleSuperUser")} (${superUserCount})` },
    { value: "admin", label: `${t("platform.roleAdmin")} (${adminCount})` },
  ];

  return (
    <ModuleWorkToolbar
      regionLabel={t("platform.manageAdmins")}
      shownCountLabel={t("platform.shownCountOfTotal", { shown: shownCount, total: totalCount })}
      search={search}
      onSearchChange={onSearchChange}
      searchPlaceholder={t("platform.searchAdminsPlaceholder")}
      searchId="platform-admins-search"
      // The platform console wires no `/` focus shortcut.
      searchShortcutHint={false}
      isSearching={isSearching}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      clearFiltersLabel={t("common.clearFilters")}
      filterButton={
        <ModuleFilterDropdown
          label={t("common.filters")}
          activeCount={roleFilter === "all" ? 0 : 1}
          clearLabel={t("common.clearFilters")}
          onClear={onClearFilters}
        >
          <ModuleFilterRadioGroup
            label={t("platform.roleLevel")}
            options={roleOptions}
            value={roleFilter}
            onValueChange={(value) => onRoleFilterChange(value as AdminRoleFilter)}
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
