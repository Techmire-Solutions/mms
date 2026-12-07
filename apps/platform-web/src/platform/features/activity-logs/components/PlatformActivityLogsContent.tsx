import React from "react";
import { Activity, ShieldAlert, Download, RefreshCw } from "lucide-react";
import { useTranslation } from "@mms/fe-core/i18n";
import { usePlatformActivityLogs } from "@/platform/features/activity-logs/hooks/usePlatformActivityLogs";
import {
  Button,
  EmptyState,
  ErrorState,
  CardSkeleton,
  WidgetCard,
  WidgetCardHeader,
} from "@mms/ui";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import {
  ModuleFilterDivider,
  ModuleFilterDropdown,
  ModuleFilterRadioGroup,
} from "@mms/ui/app/ModuleFiltersMenuButton";
import { exportActivityLogsCsv } from "@/platform/features/activity-logs/lib/exportActivityLogsCsv";
import {
  useActivityLogsFilter,
  type LogTimeframe,
} from "@/platform/features/activity-logs/hooks/useActivityLogsFilter";
import type { LogCategory } from "@/platform/features/activity-logs/lib/activityLogMeta";
import { PlatformActivityLogsTimeline } from "@/platform/features/activity-logs/components/PlatformActivityLogsTimeline";
import { ActivityLogInspectModal } from "@/platform/features/activity-logs/components/ActivityLogInspectModal";
import type { PlatformActivityLogItem } from "@/platform/features/activity-logs/hooks/usePlatformActivityLogs";

export function PlatformActivityLogsContent(): React.JSX.Element {
  const { t } = useTranslation();
  const { data: logs, isLoading, isError, refetch, isFetching } = usePlatformActivityLogs();
  const [inspectLog, setInspectLog] = React.useState<PlatformActivityLogItem | null>(null);

  const {
    filterQuery,
    setFilterQuery,
    category,
    setCategory,
    timeframe,
    setTimeframe,
    handleClearFilters,
    isFiltered,
    items,
  } = useActivityLogsFilter(logs);

  if (isLoading) return <CardSkeleton count={3} className="grid-cols-1" />;

  if (isError) {
    return (
      <ErrorState
        title={t("platform.loadFailed")}
        description={t("platform.loadFailedHint")}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6 w-full text-start">
      <ModuleWorkToolbar
        regionLabel={t("platform.activityLogsTitle")}
        search={filterQuery}
        onSearchChange={setFilterQuery}
        searchPlaceholder={t("platform.filterLogsPlaceholder")}
        searchId="platform-logs-search"
        // No focus shortcut is wired on the platform console, so do not advertise one.
        searchShortcutHint={false}
        isSearching={isFetching}
        hasActiveFilters={isFiltered}
        onClearFilters={handleClearFilters}
        clearFiltersLabel={t("common.clearFilters")}
        filterButton={
          // Category and timeframe are facets: they live in the Filters menu.
          <ModuleFilterDropdown
            label={t("common.filters")}
            activeCount={Number(category !== "all") + Number(timeframe !== "all")}
            clearLabel={t("common.clearFilters")}
            onClear={handleClearFilters}
          >
            <ModuleFilterRadioGroup
              label={t("platform.logs.categoryAll")}
              value={category}
              onValueChange={(value) => setCategory(value as LogCategory)}
              options={[
                { value: "all", label: t("platform.logs.categoryAll") },
                { value: "auth", label: t("platform.logs.categoryAuth") },
                { value: "workspace", label: t("platform.logs.categoryWorkspace") },
                { value: "system", label: t("platform.logs.categorySystem") },
                { value: "admin", label: t("platform.logs.categoryAdmin") },
              ]}
            />
            <ModuleFilterDivider />
            <ModuleFilterRadioGroup
              label={t("platform.logs.timeAll")}
              value={timeframe}
              onValueChange={(value) => setTimeframe(value as LogTimeframe)}
              options={[
                { value: "all", label: t("platform.logs.timeAll") },
                { value: "today", label: t("platform.logs.timeToday") },
                { value: "7d", label: t("platform.logs.timeWeek") },
                { value: "30d", label: t("platform.logs.timeMonth") },
              ]}
            />
          </ModuleFilterDropdown>
        }
      />

      <WidgetCard className="p-6 space-y-6">
        <WidgetCardHeader
          icon={<Activity className="w-5 h-5 text-primary" />}
          title={t("platform.activityLogsTitle")}
          subtitle={t("platform.activityLogsSubtitle")}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={RefreshCw}
                loading={isFetching}
                onClick={() => void refetch()}
                className="min-w-11"
                title={t("common.refresh")}
                aria-label={t("common.refresh")}
              />
              <Button
                variant="outline"
                size="sm"
                icon={Download}
                onClick={() => exportActivityLogsCsv(items)}
                disabled={items.length === 0}
                title={t("platform.exportCsv")}
              >
                {t("platform.exportCsv")}
              </Button>
            </div>
          }
        />

        {items.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title={isFiltered ? t("platform.noMatchingLogs") : t("platform.noActivityLogsYet")}
            action={
              isFiltered ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  {t("common.clearFilters")}
                </Button>
              ) : undefined
            }
            compact
          />
        ) : (
          <PlatformActivityLogsTimeline logs={items} onInspect={setInspectLog} />
        )}
      </WidgetCard>

      <ActivityLogInspectModal log={inspectLog} onClose={() => setInspectLog(null)} />
    </div>
  );
}

export default PlatformActivityLogsContent;
