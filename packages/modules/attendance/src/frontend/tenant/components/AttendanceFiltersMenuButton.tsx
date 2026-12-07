import React from "react";
import { SlidersHorizontal } from "lucide-react";
import {
  ModuleFilterDivider,
  ModuleFilterDropdown,
  ModuleFilterRadioGroup,
} from "@mms/ui/app/ModuleFiltersMenuButton";
import { DateRangeFilterBar } from "@mms/fe-core/components/DateRangeFilterBar";
import { useTranslation } from "@mms/fe-core/i18n";
import type { AttendanceStatus } from "../lib/attendanceData";

export interface AttendanceFiltersMenuButtonProps {
  statusFilter: string;
  activeFilterCount: number;
  statuses: AttendanceStatus[];
  statusLabel: (statusId: string) => string;
  onChangeStatus: (value: string) => void;
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onClearFilters: () => void;
}

/** Attendance Records Work single Filters menu — status radio group on shared chrome. */
export function AttendanceFiltersMenuButton({
  statusFilter,
  activeFilterCount,
  statuses,
  statusLabel,
  onChangeStatus,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  onClearFilters,
}: AttendanceFiltersMenuButtonProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <ModuleFilterDropdown
      label={t("attendance.filters")}
      activeCount={activeFilterCount}
      icon={SlidersHorizontal}
      clearLabel={t("attendance.clearFilters")}
      onClear={onClearFilters}
    >
      <ModuleFilterRadioGroup
        label={t("attendance.filter.status")}
        options={[
          { value: "all", label: t("attendance.filter.all") },
          ...statuses.map((status) => ({
            value: status.id,
            label: statusLabel(status.id),
          })),
        ]}
        value={statusFilter}
        onValueChange={onChangeStatus}
      />

      {/* Date range is a filter — it belongs here, not as a toolbar row. */}
      <ModuleFilterDivider />
      <DateRangeFilterBar
        idPrefix="attendance-menu"
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDateFromChange={onDateFromChange}
        onDateToChange={onDateToChange}
        pickerClassName="w-full min-w-0 text-sm"
      />
    </ModuleFilterDropdown>
  );
}
