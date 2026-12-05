import React from "react";
import type { PlatformUserProfile } from "@mms/contracts";
import { formatDate } from "@mms/contracts";
import { BiDiText } from "@mms/ui/app/BiDiText";
import { WorkBatchTable, type WorkBatchTableColumn } from "@mms/fe-core/components/WorkBatchTable";
import {
  deriveSelectionState,
  WORK_TABLE_CONTAINER_CLASS,
  WORK_TABLE_INTERACTIVE_ROW_CLASS,
} from "@mms/fe-core/components/workBatchTableTypes";
import { WORK_TABLE_ACTIONS_WIDTH_WIDE } from "@mms/fe-core/components/workBatchTableWidths";
import {
  PlatformAdminAccountStatusBadge,
  PlatformAdminRoleBadge,
  PlatformAdminPermissionsBadges,
} from "@/platform/features/users/components/admin/PlatformAdminBadges";
import { PlatformAdminActionButtons } from "@/platform/features/users/components/admin/PlatformAdminActionButtons";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";
import type { usePlatformUserDescriptor } from "@/platform/features/users/hooks/usePlatformUserDescriptor";
import { toColumnResize, type DataTableColumnLayout } from "@mms/fe-core/components/data-table";
import { resolveVisibleDescriptorColumns } from "@mms/fe-core/hooks/useDescriptorColumnLayout";

export type DangerMode = "disable" | "enable" | "delete";

export interface PlatformAdminsTableViewProps {
  admins: PlatformUserProfile[];
  descriptor: ReturnType<typeof usePlatformUserDescriptor>;
  columnLayout?: DataTableColumnLayout;
  onInspect: (admin: PlatformUserProfile) => void;
  onEditAccess: (admin: PlatformUserProfile) => void;
  onToggleStatus: (admin: PlatformUserProfile, mode: DangerMode) => void;
  onDelete: (admin: PlatformUserProfile) => void;
  verifyPending: boolean;
  onVerifyEmail: (adminId: string) => void;
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: () => void;
}

export function PlatformAdminsTableView({
  admins,
  descriptor,
  columnLayout,
  onInspect,
  onEditAccess,
  onToggleStatus,
  onDelete,
  verifyPending,
  onVerifyEmail,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
}: PlatformAdminsTableViewProps): React.JSX.Element {
  const { isSuperUser } = usePlatformPermissions();
  // Viewers without admin-management rights keep selection (bulk export) but
  // should not get an empty Actions column consuming 224px on every row.
  const canManageAdmins = isSuperUser;

  const selection = React.useMemo(() => {
    if (!selectedIds || !onToggleSelect || !onToggleSelectAll) return undefined;
    return {
      selectedIds,
      onSelectOne: onToggleSelect,
      onSelectAll: onToggleSelectAll,
      ...deriveSelectionState(admins, selectedIds),
    };
  }, [admins, selectedIds, onToggleSelect, onToggleSelectAll]);

  const columns: WorkBatchTableColumn<PlatformUserProfile>[] = React.useMemo(() => {
    return resolveVisibleDescriptorColumns(
      descriptor.getTableColumns(),
      columnLayout?.columnRegistry,
    ).map((col) => {
      if (col.id === "name") {
        return {
          id: "name",
          kind: "identity",
          label: col.label,
          sortField: "name",
          headerClassName: "min-w-64 flex-1",
          cellClassName: "px-4 py-3 align-top min-w-64",
          render: (admin: PlatformUserProfile) => (
            <BiDiText as="p" className="font-bold text-foreground" titleFromContent>
              {admin.name}
            </BiDiText>
          ),
        };
      }
      if (col.id === "email") {
        return {
          id: "email",
          label: col.label,
          width: 200,
          headerClassName: "w-50 min-w-50",
          cellClassName: "px-4 py-3 align-top w-50 min-w-50",
          render: (admin: PlatformUserProfile) => (
            <span className="text-sm text-muted-foreground" dir="ltr">
              {admin.email}
            </span>
          ),
        };
      }
      if (col.id === "role") {
        return {
          id: "role",
          label: col.label,
          width: 120,
          headerClassName: "w-30 min-w-30",
          cellClassName: "px-4 py-3 align-top w-30 min-w-30",
          render: (admin: PlatformUserProfile) => <PlatformAdminRoleBadge admin={admin} />,
        };
      }
      if (col.id === "status" || col.id === "disabledAt") {
        return {
          id: col.id,
          label: col.label,
          width: 120,
          headerClassName: "w-30 min-w-30",
          cellClassName: "px-4 py-3 align-top w-30 min-w-30",
          render: (admin: PlatformUserProfile) => <PlatformAdminAccountStatusBadge admin={admin} />,
        };
      }
      if (col.id === "createdAt") {
        return {
          id: "createdAt",
          label: col.label,
          width: 140,
          headerClassName: "w-35 min-w-35",
          cellClassName: "px-4 py-3 align-top w-35 min-w-35 whitespace-nowrap",
          render: (admin: PlatformUserProfile) =>
            admin.createdAt ? formatDate(admin.createdAt) : "—",
        };
      }
      // Permission capabilities are shown by the cards view and the inspect/edit
      // dialogs. A table column listing every capability made each row several
      // hundred pixels tall, so it is not repeated here.
      return {
        id: col.id,
        label: col.label,
        width: 180,
        headerClassName: "w-45 min-w-45",
        cellClassName: "px-4 py-3 align-top w-45 min-w-45",
        render: (admin: PlatformUserProfile) => <PlatformAdminPermissionsBadges admin={admin} />,
      };
    });
  }, [descriptor, columnLayout]);

  return (
    <WorkBatchTable
      data={admins}
      columns={columns}
      onRowClick={onInspect}
      selection={selection}
      actionsHeaderClassName={canManageAdmins ? "w-56 min-w-56" : undefined}
      actionsCellClassName={canManageAdmins ? "w-56 min-w-56 align-top" : undefined}
      actionsWidth={canManageAdmins ? WORK_TABLE_ACTIONS_WIDTH_WIDE : undefined}
      renderRowActions={
        canManageAdmins
          ? (admin) => (
              <PlatformAdminActionButtons
                admin={admin}
                onEditAccess={onEditAccess}
                onToggleStatus={onToggleStatus}
                onDelete={onDelete}
                verifyPending={verifyPending}
                onVerifyEmail={onVerifyEmail}
              />
            )
          : undefined
      }
      rowClassName={() => WORK_TABLE_INTERACTIVE_ROW_CLASS}
      columnResize={toColumnResize(columnLayout)}
      containerClassName={WORK_TABLE_CONTAINER_CLASS}
    />
  );
}
