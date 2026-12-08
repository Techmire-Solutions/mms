import type { JSX } from "react";
import React from "react";
import {
  workspaceRoleLabel,
  type ModuleColumnRegistryEntry,
  type WorkspaceRole,
} from "@mms/contracts";
import {
  ModuleFilterDivider,
  ModuleFilterDropdown,
  ModuleFilterRadioGroup,
} from "@mms/ui/app/ModuleFiltersMenuButton";
import { FilterChips, type FilterChip } from "@mms/fe-core/components/FilterChips";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import { useTranslation } from "@mms/fe-core/i18n";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import type { ModuleColumnCustomizerLabels } from "@mms/fe-core/components/ModuleColumnCustomizer";
import { USERS_WORK_SEARCH_INPUT_ID } from "../hooks/useUsersKeyboardShortcuts";
import type { UsersSortField } from "../hooks/useUsersDirectoryFilters";

interface UsersListFiltersProps {
  viewMode: WorkDirectoryViewMode;
  onViewModeChange: (mode: WorkDirectoryViewMode) => void;
  search: string;
  roleFilter: string;
  statusFilter: string;
  sortField: UsersSortField;
  sortDir: "asc" | "desc";
  onSort: (field: UsersSortField) => void;
  onSortDirectionChange: (direction: "asc" | "desc") => void;
  workspaceRoles: WorkspaceRole[];
  canDelete: boolean;
  showDeleted: boolean;
  onSearchChange: (value: string) => void;
  onRoleFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onToggleDeleted?: (next: boolean) => void;
  onClearSelection: () => void;
  columnRegistry?: ModuleColumnRegistryEntry[];
  updateUserColumnLayout?: (columnRegistry: ModuleColumnRegistryEntry[]) => void;
  onResetLayout?: () => void;
  customizerLabels?: ModuleColumnCustomizerLabels;
}

export function UsersListFilters({
  search,
  roleFilter,
  statusFilter,
  sortField,
  sortDir,
  onSort,
  onSortDirectionChange,
  workspaceRoles,
  canDelete,
  showDeleted,
  onSearchChange,
  onRoleFilterChange,
  onStatusFilterChange,
  onToggleDeleted,
  onClearSelection,
  viewMode,
  onViewModeChange,
  columnRegistry,
  updateUserColumnLayout,
  onResetLayout,
  customizerLabels,
}: UsersListFiltersProps): JSX.Element {
  const { t } = useTranslation();
  const activeFilterCount =
    Number(roleFilter !== "all") + Number(!showDeleted && statusFilter !== "all");
  const hasActiveFilters = activeFilterCount > 0;
  const handleClearFilters = (): void => {
    onRoleFilterChange("all");
    onStatusFilterChange("all");
  };

  const sortOptions: Array<{ value: string; label: string }> = [
    { value: "name", label: t("users.colUser") },
    { value: "email", label: t("users.fieldContactEmail") },
    { value: "role", label: t("users.colRole") },
    { value: "status", label: t("users.colStatus") },
    { value: "lastLogin", label: t("users.colLastLogin") },
    { value: "createdAt", label: t("users.colCreated") },
  ];

  const statusLabels: Record<string, string> = {
    active: t("users.status.active"),
    inactive: t("users.status.inactive"),
    suspended: t("users.status.suspended"),
  };

  const chips: FilterChip[] = [
    ...(roleFilter !== "all"
      ? [
          {
            key: `role:${roleFilter}`,
            label: (() => {
              const matched = workspaceRoles.find((role) => role.id === roleFilter);
              return matched ? workspaceRoleLabel(matched, t) : roleFilter;
            })(),
            onRemove: () => onRoleFilterChange("all"),
          },
        ]
      : []),
    ...(!showDeleted && statusFilter !== "all"
      ? [
          {
            key: `status:${statusFilter}`,
            label: statusLabels[statusFilter] ?? statusFilter,
            onRemove: () => onStatusFilterChange("all"),
          },
        ]
      : []),
  ];

  return (
    <ModuleWorkToolbar
      regionLabel={t("page.users.title")}
      searchId={USERS_WORK_SEARCH_INPUT_ID}
      search={search}
      onSearchChange={onSearchChange}
      searchPlaceholder={t("users.searchPlaceholder")}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={handleClearFilters}
      clearFiltersLabel={t("common.clearFilters")}
      filterChips={<FilterChips chips={chips} onClearAll={handleClearFilters} />}
      viewModeToggle={{
        viewMode,
        onViewModeChange,
      }}
      columnCustomizer={
        columnRegistry && updateUserColumnLayout
          ? {
              registry: columnRegistry,
              onUpdate: updateUserColumnLayout,
              onReset: onResetLayout,
              labels: customizerLabels,
            }
          : undefined
      }
      trashToggle={
        canDelete
          ? {
              canViewDeleted: true,
              viewingDeleted: showDeleted,
              onToggle: (v) => {
                onClearSelection();
                onToggleDeleted?.(v);
              },
              activeLabel: t("users.trash.showActive"),
              deletedLabel: t("users.trash.showDeleted"),
            }
          : undefined
      }
      filterButton={
        <ModuleFilterDropdown
          label={t("common.filters")}
          activeCount={activeFilterCount}
          clearLabel={t("common.clearFilters")}
          onClear={handleClearFilters}
        >
          <ModuleFilterRadioGroup
            label={t("users.filterRole")}
            value={roleFilter}
            onValueChange={onRoleFilterChange}
            options={[
              { value: "all", label: t("users.filterAllRoles") },
              ...workspaceRoles.map((workspaceRole) => ({
                value: workspaceRole.id,
                label: workspaceRoleLabel(workspaceRole, t),
              })),
            ]}
          />
          {!showDeleted ? (
            <>
              <ModuleFilterDivider />
              <ModuleFilterRadioGroup
                label={t("users.filterStatus")}
                value={statusFilter}
                onValueChange={onStatusFilterChange}
                options={[
                  { value: "all", label: t("users.filterAllStatuses") },
                  { value: "active", label: t("users.status.active") },
                  { value: "inactive", label: t("users.status.inactive") },
                  { value: "suspended", label: t("users.status.suspended") },
                ]}
              />
            </>
          ) : null}
          {/* Card view has no sortable headers, so ordering must also be reachable here. */}
          <ModuleFilterDivider />
          <ModuleFilterRadioGroup
            label={t("users.sortBy")}
            value={sortField}
            onValueChange={(value) => onSort(value as UsersSortField)}
            options={sortOptions}
          />
          <ModuleFilterRadioGroup
            label={t("users.sortDirection")}
            value={sortDir}
            onValueChange={(value) => onSortDirectionChange(value as "asc" | "desc")}
            options={[
              { value: "asc", label: t("users.sortAsc") },
              { value: "desc", label: t("users.sortDesc") },
            ]}
          />
        </ModuleFilterDropdown>
      }
    />
  );
}
