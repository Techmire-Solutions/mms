import React from "react";
import { Plus } from "lucide-react";
import { TASK_PRIORITIES, TASK_STATUSES } from "@mms/contracts";
import {
  ModuleFilterCheckboxGroup,
  ModuleFilterDivider,
  ModuleFilterDropdown,
  ModuleFilterRadioGroup,
} from "@mms/ui/app/ModuleFiltersMenuButton";
import { DateRangeFilterBar } from "@mms/fe-core/components/DateRangeFilterBar";
import { FilterChips } from "@mms/fe-core/components/FilterChips";
import { Button } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  ModuleWorkToolbar,
  type ModuleWorkToolbarProps,
} from "@mms/fe-core/components/ModuleWorkToolbar";
import type { CompactSegmentedOption } from "@mms/ui/app/CompactSegmentedControl";
import type { FilterChip } from "@mms/fe-core/components/FilterChips";
import { TASKS_WORK_SEARCH_INPUT_ID } from "../hooks/useTasksKeyboardShortcuts";
import type { TaskQuickFilter } from "../hooks/useTasksWorkTabFilters";

export interface TasksWorkToolbarProps {
  quickFilter: TaskQuickFilter;
  quickFilterOptions: CompactSegmentedOption<TaskQuickFilter>[];
  onQuickFilterChange: (value: TaskQuickFilter) => void;
  searchInput: string;
  onSearchChange: (value: string) => void;
  shownCount: number;
  statusFilter: string[];
  onStatusFilterChange: (update: (current: string[]) => string[]) => void;
  priorityFilter: string[];
  onPriorityFilterChange: (update: (current: string[]) => string[]) => void;
  dueFrom?: string;
  dueTo?: string;
  onDueRangeChange: (range: { start?: string; end?: string }) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  activeChips: FilterChip[];
  trashToggle: ModuleWorkToolbarProps["trashToggle"];
  viewMode: NonNullable<ModuleWorkToolbarProps["viewModeToggle"]>["viewMode"];
  onViewModeChange: NonNullable<ModuleWorkToolbarProps["viewModeToggle"]>["onViewModeChange"];
  columnCustomizer: NonNullable<ModuleWorkToolbarProps["columnCustomizer"]>;
}

/**
 * Work toolbar for the Tasks directory. Every facet — quick filter, status, priority
 * and due date — lives in the single Filters menu (gold-standard table header).
 * Split out of `TasksWorkTab` to keep the tier inside the 300-LOC ceiling.
 */
export function TasksWorkToolbar({
  quickFilter,
  quickFilterOptions,
  onQuickFilterChange,
  searchInput,
  onSearchChange,
  shownCount,
  statusFilter,
  onStatusFilterChange,
  priorityFilter,
  onPriorityFilterChange,
  dueFrom,
  dueTo,
  onDueRangeChange,
  hasActiveFilters,
  onClearFilters,
  activeChips,
  trashToggle,
  viewMode,
  onViewModeChange,
  columnCustomizer,
}: TasksWorkToolbarProps): React.JSX.Element {
  const { t } = useTranslation();

  const activeFilterCount =
    priorityFilter.length +
    statusFilter.length +
    (quickFilter !== "all" ? 1 : 0) +
    (dueFrom || dueTo ? 1 : 0);

  return (
    <ModuleWorkToolbar
      regionLabel={t("nav.tasks")}
      shownCountLabel={t("tasks.shownCount", { count: shownCount })}
      search={searchInput}
      onSearchChange={onSearchChange}
      searchId={TASKS_WORK_SEARCH_INPUT_ID}
      searchPlaceholder={t("tasks.searchPlaceholder")}
      filterButton={
        <ModuleFilterDropdown
          label={t("common.filters")}
          activeCount={activeFilterCount}
          clearLabel={t("common.clearFilters")}
          onClear={onClearFilters}
        >
          <ModuleFilterRadioGroup
            label={t("tasks.quickFilterLabel")}
            value={quickFilter}
            onValueChange={(value) => onQuickFilterChange(value as TaskQuickFilter)}
            options={[{ value: "all", label: t("common.all") }, ...quickFilterOptions]}
          />
          <ModuleFilterDivider />
          <ModuleFilterCheckboxGroup
            label={t("tasks.status")}
            options={TASK_STATUSES.map((status) => ({
              value: status,
              label: t(`tasks.status.${status}`),
            }))}
            selected={statusFilter}
            onToggle={(value) =>
              onStatusFilterChange((current) =>
                current.includes(value) ? current.filter((s) => s !== value) : [...current, value],
              )
            }
          />
          <ModuleFilterDivider />
          <ModuleFilterCheckboxGroup
            label={t("tasks.priority")}
            options={TASK_PRIORITIES.map((priority) => ({
              value: priority,
              label: t(`tasks.priority.${priority}` as Parameters<typeof t>[0]),
            }))}
            selected={priorityFilter}
            onToggle={(value) =>
              onPriorityFilterChange((current) =>
                current.includes(value) ? current.filter((p) => p !== value) : [...current, value],
              )
            }
          />
          <ModuleFilterDivider />
          <DateRangeFilterBar
            idPrefix="tasks-menu"
            dateFrom={dueFrom ?? ""}
            dateTo={dueTo ?? ""}
            onDateFromChange={(value) => onDueRangeChange({ start: value, end: dueTo })}
            onDateToChange={(value) => onDueRangeChange({ start: dueFrom, end: value })}
            fromPlaceholder={t("tasks.dateFrom")}
            toPlaceholder={t("tasks.dateTo")}
            pickerClassName="w-full min-w-0 text-sm"
          />
        </ModuleFilterDropdown>
      }
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
      clearFiltersLabel={t("common.clearFilters")}
      filterChips={<FilterChips chips={activeChips} onClearAll={onClearFilters} />}
      trashToggle={trashToggle}
      viewModeToggle={{ viewMode, onViewModeChange }}
      columnCustomizer={columnCustomizer}
    />
  );
}

/** Create CTA rendered as the empty directory action (honours `canWrite` and trash mode). */
export function TasksEmptyCreateAction({
  canWrite,
  viewingDeleted,
  onAddNew,
}: {
  canWrite: boolean;
  viewingDeleted: boolean;
  onAddNew: () => void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (!canWrite || viewingDeleted) return null;
  return (
    <Button variant="primary" icon={Plus} onClick={onAddNew}>
      {t("tasks.create")}
    </Button>
  );
}
