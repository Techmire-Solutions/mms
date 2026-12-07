import type React from "react";
import type { ModuleColumnCustomizerProps } from "@mms/fe-core/components/ModuleColumnCustomizer";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import { FilterChips } from "@mms/fe-core/components/FilterChips";
import type { FilterChip } from "@mms/fe-core/components/FilterChips";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { useTranslation } from "@mms/fe-core/i18n";
import type { AppTranslationKey } from "@mms/contracts";
import { InvoicesFiltersMenuButton } from "./InvoicesFiltersMenuButton";

export const FINANCE_INVOICES_WORK_SEARCH_INPUT_ID = "finance-invoices-work-search";

export interface InvoicesListFiltersProps {
  viewMode: WorkDirectoryViewMode;
  onViewModeChange: (mode: WorkDirectoryViewMode) => void;
  search: string;
  filterStatus: string[];
  canDelete?: boolean;
  showDeleted?: boolean;
  onToggleDeleted?: () => void;
  columnCustomizer?: ModuleColumnCustomizerProps;
  onSearchChange: (value: string) => void;
  onToggleStatus: (status: string) => void;
  onClearStatuses: () => void;
}

export function InvoicesListFilters({
  viewMode,
  onViewModeChange,
  search,
  filterStatus,
  canDelete = false,
  showDeleted = false,
  onToggleDeleted,
  columnCustomizer,
  onSearchChange,
  onToggleStatus,
  onClearStatuses,
}: InvoicesListFiltersProps): React.JSX.Element {
  const { t } = useTranslation();
  const statusLabel = (status: string) => t(`finance.invoiceStatus.${status}` as AppTranslationKey);

  const chips: FilterChip[] = filterStatus.map((status) => ({
    key: `status:${status}`,
    label: statusLabel(status),
    onRemove: () => onToggleStatus(status),
  }));

  return (
    <ModuleWorkToolbar
      regionLabel={t("finance.invoices")}
      search={search}
      onSearchChange={onSearchChange}
      searchPlaceholder={t("finance.searchInvoices")}
      searchId={FINANCE_INVOICES_WORK_SEARCH_INPUT_ID}
      hasActiveFilters={filterStatus.length > 0}
      clearFiltersLabel={t("finance.clearFilters")}
      onClearFilters={onClearStatuses}
      filterButton={
        <InvoicesFiltersMenuButton
          filterStatus={filterStatus}
          activeFilterCount={filterStatus.length}
          onToggleStatus={onToggleStatus}
          onClearFilters={onClearStatuses}
        />
      }
      filterChips={<FilterChips chips={chips} onClearAll={onClearStatuses} />}
      trashToggle={
        canDelete && onToggleDeleted
          ? {
              canViewDeleted: canDelete,
              viewingDeleted: showDeleted,
              onToggle: onToggleDeleted,
              activeLabel: t("finance.trash.showActive"),
              deletedLabel: t("finance.trash.showDeleted"),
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
    />
  );
}
