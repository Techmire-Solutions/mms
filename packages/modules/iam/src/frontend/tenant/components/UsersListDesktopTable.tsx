import React from "react";
import type { SystemUser } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { UserAvatar } from "@mms/ui/app/UserAvatar";
import { UsersRowActions } from "./UsersRowActions";
import type { UsersSortField } from "../hooks/useUsersDirectoryFilters";
import { renderUserWorkColumnValue } from "./userWorkColumnCell";
import { WorkBatchTable, type WorkBatchTableColumn } from "../host/WorkBatchTable";

interface UsersListDesktopTableProps {
  users: SystemUser[];
  selectedIds: string[];
  allSelected: boolean;
  someSelected: boolean;
  canWrite: boolean;
  canDelete: boolean;
  showDeleted: boolean;
  formatLoginDate: (timestamp: string) => string;
  onToggleSelect: (id: string) => void;
  onToggleAll: () => void;
  onView: (user: SystemUser) => void;
  onEdit: (user: SystemUser) => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onResetPassword: (user: SystemUser) => void;
  getColumnWidth?: (key: string) => number | undefined;
  onColumnResize?: (key: string, width: number) => void;
  isColumnVisible?: (key: string) => boolean;
  sortField: UsersSortField;
  sortDir: "asc" | "desc";
  onSort: (field: UsersSortField) => void;
}

export function UsersListDesktopTable({
  users,
  selectedIds,
  allSelected,
  someSelected,
  canWrite,
  canDelete,
  showDeleted,
  formatLoginDate,
  onToggleSelect,
  onToggleAll,
  onView,
  onEdit,
  onDelete,
  onRestore,
  onResetPassword,
  getColumnWidth,
  onColumnResize,
  isColumnVisible,
  sortField,
  sortDir,
  onSort,
}: UsersListDesktopTableProps): React.JSX.Element {
  const { t } = useTranslation();
  const visible = React.useMemo(() => isColumnVisible ?? (() => true), [isColumnVisible]);
  const columnContext = React.useMemo(() => ({ t, formatLoginDate }), [t, formatLoginDate]);

  const columns = React.useMemo<WorkBatchTableColumn<SystemUser>[]>(() => {
    const cols: WorkBatchTableColumn<SystemUser>[] = [
      {
        id: "user",
        kind: "identity",
        label: t("users.colUser"),
        // Server-side ordering: the endpoint re-sorts and re-pages, so the table
        // renders the controlled order instead of sorting only the visible page.
        sortField: "name",
        sortable: true,
        headerClassName: "px-3 py-2.5",
        noWrap: true,
        cellClassName: "px-3 py-2.5",
        render: (user) => (
          <div className="flex items-center gap-2.5">
            <UserAvatar name={user.name || user.email} id={user.id} size="sm" />
            <p className="text-sm font-semibold text-foreground">
              {user.name?.trim() || user.email || ""}
            </p>
          </div>
        ),
      },
    ];

    if (visible("email")) {
      cols.push({
        id: "email",
        kind: "email",
        label: t("users.fieldContactEmail"),
        sortField: "email",
        sortable: true,
        headerClassName: "px-3 py-2.5",
        cellClassName: "px-3 py-2.5 text-xs text-muted-foreground",
        render: (user) => renderUserWorkColumnValue(user, "email", columnContext),
      });
    }

    if (visible("role")) {
      cols.push({
        id: "role",
        sortField: "role",
        sortable: true,
        kind: "status",
        label: t("users.colRole"),
        headerClassName: "px-3 py-2.5",
        cellClassName: "px-3 py-2.5",
        render: (user) => renderUserWorkColumnValue(user, "role", columnContext),
      });
    }

    if (visible("status")) {
      cols.push({
        id: "status",
        sortField: "status",
        sortable: true,
        kind: "status",
        label: t("users.colStatus"),
        headerClassName: "px-3 py-2.5",
        cellClassName: "px-3 py-2.5",
        render: (user) => renderUserWorkColumnValue(user, "status", columnContext),
      });
    }

    if (visible("lastLogin")) {
      cols.push({
        id: "lastLogin",
        sortField: "lastLogin",
        sortable: true,
        kind: "dateTime",
        label: t("users.colLastLogin"),
        headerClassName: "px-3 py-2.5",
        noWrap: true,
        cellClassName: "px-3 py-2.5 text-xs text-muted-foreground",
        render: (user) => renderUserWorkColumnValue(user, "lastLogin", columnContext),
      });
    }

    if (visible("created")) {
      cols.push({
        id: "created",
        sortField: "createdAt",
        sortable: true,
        kind: "date",
        label: t("users.colCreated"),
        headerClassName: "px-3 py-2.5",
        noWrap: true,
        cellClassName: "px-3 py-2.5 font-mono text-xs text-muted-foreground",
        render: (user) => renderUserWorkColumnValue(user, "created", columnContext),
      });
    }

    if (visible("twoFactor")) {
      cols.push({
        id: "twoFactor",
        kind: "boolean",
        label: t("users.col2fa"),
        headerClassName: "px-3 py-2.5",
        cellClassName: "px-3 py-2.5",
        render: (user) => renderUserWorkColumnValue(user, "twoFactor", columnContext),
      });
    }

    return cols;
  }, [columnContext, t, visible]);

  return (
    <WorkBatchTable
      data={users}
      columns={columns}
      stickyColumnId="user"
      className="table-fixed"
      tableBodyClassName="divide-y divide-border"
      onRowClick={onView}
      selection={
        canDelete
          ? {
              selectedIds,
              onSelectOne: (id: string) => onToggleSelect(String(id)),
              onSelectAll: onToggleAll,
              allSelected,
              someSelected,
              selectAllAriaLabel: t("users.selectAll"),
              selectRowAriaLabel: (user) => t("users.selectRow", { name: user.name }),
            }
          : undefined
      }
      columnResize={{
        getColumnWidth: (key) => getColumnWidth?.(key),
        onColumnResize,
      }}
      sort={{ field: sortField, dir: sortDir, onSort: (field) => onSort(field as UsersSortField) }}
      renderRowActions={(user) => (
        <UsersRowActions
          user={user}
          canWrite={canWrite}
          canDelete={canDelete}
          showDeleted={showDeleted}
          onView={onView}
          onEdit={onEdit}
          onDelete={onDelete}
          onRestore={onRestore}
          onResetPassword={onResetPassword}
        />
      )}
    />
  );
}
