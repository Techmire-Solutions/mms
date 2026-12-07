import type { AppTranslationKey } from "@mms/contracts";
import { FilterChips } from "@mms/fe-core/components/FilterChips";
import { type ModuleColumnCustomizerProps } from "@mms/fe-core/components/moduleColumnCustomizerTypes";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { SubTabBar } from "@mms/ui/app/SubTabBar";
import { useTranslation } from "@mms/fe-core/i18n";
import { AccountingFiltersMenuButton } from "../index";
import { getJournalTagLabel } from "../index";

export const ACCOUNTING_WORK_SEARCH_INPUT_ID = "accounting-work-search";

type JournalMode = "simple" | "advanced";

interface JournalEntriesListFiltersProps {
  viewMode: WorkDirectoryViewMode;
  onViewModeChange: (mode: WorkDirectoryViewMode) => void;
  mode: JournalMode;
  modeTabs: Array<{ key: JournalMode; label: string }>;
  search: string;
  statusFilter: string;
  tagFilter: string;
  dateFrom: string;
  dateTo: string;
  canWrite: boolean;
  canDelete?: boolean;
  showDeleted: boolean;
  onToggleDeleted?: () => void;
  columnCustomizer?: ModuleColumnCustomizerProps;
  onModeChange: (mode: JournalMode) => void;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onTagFilterChange: (value: string) => void;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onOpenNew: () => void;
}

export function JournalEntriesListFilters({
  viewMode,
  onViewModeChange,
  mode,
  modeTabs,
  search,
  statusFilter,
  tagFilter,
  dateFrom,
  dateTo,
  canWrite: _canWrite,
  canDelete = false,
  showDeleted,
  onToggleDeleted,
  columnCustomizer,
  onModeChange,
  onSearchChange,
  onStatusFilterChange,
  onTagFilterChange,
  onDateFromChange,
  onDateToChange,
  onOpenNew: _onOpenNew,
}: JournalEntriesListFiltersProps) {
  const { t } = useTranslation();
  const activeFilterCount =
    (statusFilter !== "all" ? 1 : 0) +
    (tagFilter !== "all" ? 1 : 0) +
    Number(Boolean(dateFrom || dateTo));
  const chips = [
    ...(statusFilter !== "all"
      ? [
          {
            key: `status:${statusFilter}`,
            label: t(`accounting.journal.status.${statusFilter}` as AppTranslationKey),
            onRemove: () => onStatusFilterChange("all"),
          },
        ]
      : []),
    ...(tagFilter !== "all"
      ? [
          {
            key: `tag:${tagFilter}`,
            label: getJournalTagLabel(tagFilter, t),
            onRemove: () => onTagFilterChange("all"),
          },
        ]
      : []),
    ...(dateFrom || dateTo
      ? [
          {
            key: "dateRange",
            label: t("accounting.journal.dashboard.dateRange"),
            onRemove: () => {
              onDateFromChange("");
              onDateToChange("");
            },
          },
        ]
      : []),
  ];

  const clearFilters = (): void => {
    onStatusFilterChange("all");
    onTagFilterChange("all");
    onDateFromChange("");
    onDateToChange("");
  };

  return (
    <>
      <SubTabBar
        tabs={modeTabs}
        value={mode}
        onChange={onModeChange}
        panelIdPrefix="journal-mode-advanced"
      />
      <ModuleWorkToolbar
        regionLabel={t("nav.accounting")}
        search={search}
        onSearchChange={onSearchChange}
        searchPlaceholder={t("accounting.journal.dashboard.searchPlaceholder")}
        searchId={ACCOUNTING_WORK_SEARCH_INPUT_ID}
        hasActiveFilters={activeFilterCount > 0}
        onClearFilters={clearFilters}
        clearFiltersLabel={t("common.clearFilters")}
        filterButton={
          <AccountingFiltersMenuButton
            statusFilter={statusFilter}
            tagFilter={tagFilter}
            activeFilterCount={activeFilterCount}
            onChangeStatus={onStatusFilterChange}
            onChangeTag={onTagFilterChange}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={onDateFromChange}
            onDateToChange={onDateToChange}
            onClearFilters={clearFilters}
          />
        }
        trashToggle={
          canDelete && onToggleDeleted
            ? {
                canViewDeleted: canDelete,
                viewingDeleted: showDeleted,
                onToggle: onToggleDeleted,
                activeLabel: t("accounting.trash.showActive"),
                deletedLabel: t("accounting.trash.showDeleted"),
              }
            : undefined
        }
        viewModeToggle={{
          viewMode,
          onViewModeChange,
        }}
        columnCustomizer={
          columnCustomizer
            ? {
                registry: columnCustomizer.columnRegistry,
                onUpdate: columnCustomizer.updateUserColumnLayout,
                onReset: columnCustomizer.onResetLayout,
                labels: columnCustomizer.labels,
              }
            : undefined
        }
        filterChips={<FilterChips chips={chips} onClearAll={clearFilters} />}
      />
    </>
  );
}
