import React from "react";
import { Activity } from "lucide-react";
import { formatDate, type ActivityLog } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { type TranslationFunction } from "@mms/fe-core/i18n";
import { useGlobalSettings } from "../host/useGlobalSettings";
import { EmptyState } from "@mms/ui";
import { ReportDataGridContainer } from "../host/ReportDataGridContainer";
import { ActivityActionBadge } from "./UserBadges";
import { WorkBatchTable, type WorkBatchTableColumn } from "@mms/fe-core/components/WorkBatchTable";
import { ModuleDirectoryCards } from "@mms/fe-core/components/ModuleDirectoryCards";
import { EntityCard } from "@mms/fe-core/components/EntityCard";
import { StatGrid, StatRow } from "@mms/ui/app/StatGrid";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import {
  resolveVisibleColumns,
  toColumnResize,
  type DataTableColumnLayout,
} from "@mms/fe-core/components/data-table";

/** EntityCard tile (report) — not DirectoryEntityCard. */
export interface ActivityLogsListProps {
  paginated: ActivityLog[];
  filteredLogs?: ActivityLog[];
  filteredCount: number;
  page: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  userNameFor: (log: ActivityLog) => string;
  viewMode: WorkDirectoryViewMode;
  columnLayout?: DataTableColumnLayout;
}

function useActivityLogColumns(
  t: TranslationFunction,
  fmtTs: (ts: string) => string,
  userNameFor: (log: ActivityLog) => string,
): WorkBatchTableColumn<ActivityLog>[] {
  return React.useMemo<WorkBatchTableColumn<ActivityLog>[]>(
    () => [
      {
        id: "time",
        kind: "dateTime",
        label: t("users.activityColTime"),
        noWrap: true,
        cellClassName: "px-3 py-2.5 text-xs text-muted-foreground",
        render: (log) => fmtTs(log.ts),
      },
      {
        id: "user",
        kind: "person",
        label: t("users.activityColUser"),
        cellClassName: "px-3 py-2.5 text-xs font-semibold text-foreground",
        render: (log) => userNameFor(log),
      },
      {
        id: "action",
        kind: "shortText",
        label: t("users.activityColAction"),
        cellClassName: "px-3 py-2.5",
        render: (log) => <ActivityActionBadge action={log.action} />,
      },
      {
        id: "detail",
        kind: "longText",
        label: t("users.activityColDetail"),
        cellClassName: "px-3 py-2.5 text-xs text-muted-foreground",
        render: (log) => log.detail,
      },
      {
        id: "ip",
        kind: "reference",
        label: t("users.activityColIp"),
        noWrap: true,
        cellClassName: "px-3 py-2.5 font-mono text-xs text-muted-foreground",
        render: (log) => log.ip,
      },
    ],
    [t, fmtTs, userNameFor],
  );
}

export function ActivityLogsList({
  paginated,
  filteredLogs,
  filteredCount,
  page,
  pageSize = 15,
  onPageChange,
  userNameFor,
  viewMode,
  columnLayout,
}: ActivityLogsListProps): React.JSX.Element {
  const { t } = useTranslation();
  const globalSettings = useGlobalSettings();
  const fmtTs = React.useCallback(
    (ts: string): string => formatDate(ts, globalSettings.dateFormat, false),
    [globalSettings.dateFormat],
  );

  const columns = useActivityLogColumns(t, fmtTs, userNameFor);

  const visibleColumns = React.useMemo(
    () => (columnLayout ? resolveVisibleColumns(columns, columnLayout.columnRegistry) : columns),
    [columns, columnLayout],
  );
  const visibleColumnIds = React.useMemo(
    () => new Set(visibleColumns.map((col) => col.id)),
    [visibleColumns],
  );
  const logsToExport = filteredLogs ?? paginated;

  const exportColumns = React.useMemo(
    () => [
      { key: "time", header: t("users.activityColTime") },
      { key: "user", header: t("users.activityColUser") },
      { key: "action", header: t("users.activityColAction") },
      { key: "detail", header: t("users.activityColDetail") },
      { key: "ip", header: t("users.activityColIp") },
    ],
    [t],
  );

  const exportRows = React.useMemo(
    () =>
      logsToExport.map((log) => ({
        time: fmtTs(log.ts),
        user: userNameFor(log),
        action: log.action,
        detail: log.detail,
        ip: log.ip,
      })),
    [logsToExport, fmtTs, userNameFor],
  );

  if (paginated.length === 0) {
    return <EmptyState variant="dashed" title={t("users.activityEmpty")} icon={Activity} compact />;
  }

  return (
    <ReportDataGridContainer
      title={t("users.activity")}
      columns={exportColumns}
      rows={exportRows}
      moduleId="users"
      page={page}
      total={filteredCount}
      limit={pageSize}
      onPageChange={onPageChange}
      i18nNamespace="users"
      paginationVariant="range"
    >
      {viewMode === "cards" ? (
        <ModuleDirectoryCards className="p-3">
          {paginated.map((log) => (
            <EntityCard key={log.id} className="space-y-3 p-4">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  {visibleColumnIds.has("user") ? (
                    <p className="text-sm font-semibold text-foreground">{userNameFor(log)}</p>
                  ) : null}
                  {visibleColumnIds.has("time") ? (
                    <p className="text-xs text-muted-foreground">{fmtTs(log.ts)}</p>
                  ) : null}
                </div>
                {visibleColumnIds.has("action") ? (
                  <ActivityActionBadge action={log.action} />
                ) : null}
              </div>
              {visibleColumnIds.has("detail") || visibleColumnIds.has("ip") ? (
                <StatGrid columns="1">
                  {visibleColumnIds.has("detail") ? (
                    <StatRow
                      label={t("users.activityColDetail")}
                      value={log.detail}
                      ddClassName="text-xs text-muted-foreground"
                    />
                  ) : null}
                  {visibleColumnIds.has("ip") ? (
                    <StatRow
                      label={t("users.activityColIp")}
                      value={log.ip}
                      ddClassName="font-mono text-xs text-muted-foreground"
                    />
                  ) : null}
                </StatGrid>
              ) : null}
            </EntityCard>
          ))}
        </ModuleDirectoryCards>
      ) : (
        <WorkBatchTable<ActivityLog>
          data={paginated}
          columns={visibleColumns}
          columnResize={toColumnResize(columnLayout)}
          bordered={false}
        />
      )}
    </ReportDataGridContainer>
  );
}
