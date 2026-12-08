import React, { useCallback, useMemo, useState } from "react";
import { type ActivityLog, type SystemUser, type WorkspaceUser } from "@mms/contracts";
import { useLocalPagination } from "@mms/fe-core/hooks/useLocalPagination";
import { useWorkDirectoryViewMode } from "@mms/fe-core/tenant";
import type { DataTableColumnLayout } from "@mms/fe-core/components/data-table";
import { ActivityLogsFilters } from "./ActivityLogsFilters";
import { ActivityLogsList } from "./ActivityLogsList";

const PAGE_SIZE = 15;

export interface ActivityLogsProps {
  logs: ActivityLog[];
  users: Array<SystemUser | WorkspaceUser>;
  columnLayout?: DataTableColumnLayout;
}

export function ActivityLogs({ logs, users, columnLayout }: ActivityLogsProps): React.JSX.Element {
  const [userFilter, setUser] = useState("all");
  const [actionFilter, setAct] = useState("all");
  const [dateFrom, setFrom] = useState("");
  const [dateTo, setTo] = useState("");
  const { viewMode, setViewMode } = useWorkDirectoryViewMode();

  const userNamesById = useMemo(() => {
    const map = new Map<string, string>();
    for (const user of users) {
      map.set(user.id, user.name);
    }
    return map;
  }, [users]);

  const userNameFor = useCallback(
    (log: ActivityLog): string => log.userName ?? userNamesById.get(log.userId) ?? log.userId,
    [userNamesById],
  );

  const baseFilteredLogs = useMemo(() => {
    const fromTime = dateFrom ? Date.parse(`${dateFrom}T00:00:00.000Z`) : Number.NaN;
    const toTime = dateTo ? Date.parse(`${dateTo}T23:59:59.999Z`) : Number.NaN;
    return logs.filter((log) => {
      if (userFilter !== "all" && log.userId !== userFilter) return false;
      if (actionFilter !== "all" && log.action !== actionFilter) return false;
      const logTime = Date.parse(log.ts);
      if (dateFrom) {
        if (Number.isFinite(logTime) && Number.isFinite(fromTime)) {
          if (logTime < fromTime) return false;
        } else if (log.ts < dateFrom) {
          return false;
        }
      }
      if (dateTo) {
        if (Number.isFinite(logTime) && Number.isFinite(toTime)) {
          if (logTime > toTime) return false;
        } else if (log.ts > `${dateTo}T23:59:59.999Z`) {
          return false;
        }
      }
      return true;
    });
  }, [logs, userFilter, actionFilter, dateFrom, dateTo]);

  const searchFields = useCallback(
    (log: ActivityLog) => [userNameFor(log), log.detail],
    [userNameFor],
  );

  const {
    searchQuery: search,
    setSearchQuery: setSearch,
    currentPage: page,
    setCurrentPage: setPage,
    paginatedItems: paginated,
    filteredItems: filtered,
  } = useLocalPagination({
    items: baseFilteredLogs,
    pageSize: PAGE_SIZE,
    searchFields,
  });

  const handleUserFilterChange = (val: string) => {
    setUser(val);
    setPage(1);
  };

  const handleActionFilterChange = (val: string) => {
    setAct(val);
    setPage(1);
  };

  const handleDateFromChange = (val: string) => {
    setFrom(val);
    setPage(1);
  };

  const handleDateToChange = (val: string) => {
    setTo(val);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <ActivityLogsFilters
        search={search}
        onSearchChange={setSearch}
        userFilter={userFilter}
        onUserFilterChange={handleUserFilterChange}
        actionFilter={actionFilter}
        onActionFilterChange={handleActionFilterChange}
        dateFrom={dateFrom}
        onDateFromChange={handleDateFromChange}
        dateTo={dateTo}
        onDateToChange={handleDateToChange}
        users={users}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        columnLayout={columnLayout}
      />

      <ActivityLogsList
        paginated={paginated}
        filteredLogs={filtered}
        filteredCount={filtered.length}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        userNameFor={userNameFor}
        viewMode={viewMode}
        columnLayout={columnLayout}
      />
    </div>
  );
}
