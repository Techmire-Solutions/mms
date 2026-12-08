import { useCallback } from "react";
import {
  mergeCustomUserExportColumns,
  type AppTranslationKey,
  type UserExportColumn,
  type UsersListQuery,
} from "@mms/contracts";
import { startServerUsersCsvExport } from "../lib/startServerUsersCsvExport";
import { useModuleServerCsvExportActions } from "@mms/fe-core/lib/useModuleServerCsvExportActions";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";

export interface UseUsersExportActionsOptions {
  tableColumns: UserExportColumn[];
  canExport: boolean;
  search: string;
  roleFilter: string;
  statusFilter: string;
  viewingDeleted: boolean;
  selectedIds: string[];
}

/** Server CSV export actions for Users Work. */
export function useUsersExportActions({
  tableColumns,
  canExport,
  search,
  roleFilter,
  statusFilter,
  viewingDeleted,
  selectedIds,
}: UseUsersExportActionsOptions) {
  const { t } = useTranslation();

  // Stable callbacks keep the shared export hook's `runExport` (and therefore
  // the toolbar handlers) stable across unrelated controller re-renders.
  const buildFilteredQuery = useCallback(
    (): UsersListQuery => ({
      search: search.trim() || undefined,
      status: statusFilter !== "all" ? statusFilter : undefined,
      role: roleFilter !== "all" ? roleFilter : undefined,
    }),
    [search, roleFilter, statusFilter],
  );

  const onError = useCallback(
    (err: unknown) => {
      notify.error(t("users.exportFailed"), {
        description: err instanceof Error ? err.message : String(err),
      });
    },
    [t],
  );

  return useModuleServerCsvExportActions<UserExportColumn, UsersListQuery>({
    canExport,
    trashMode: viewingDeleted,
    selectedIds,
    columns: tableColumns,
    filename: t("users.exportFilename"),
    label: t("users.jobs.exportLabelServer"),
    successMessage: t("users.exportSuccess"),
    auditScope: "users.export_audit",
    filteredErrorScope: "users.server_export_csv",
    selectionErrorScope: "users.server_export_csv_selection",
    buildFilteredQuery,
    startExport: startServerUsersCsvExport,
    // The queue path writes the authoritative export audit row; a client-supplied
    // duplicate would let the caller forge count/scope (C-09).
    onError,
  });
}

/** Default Work export columns. */
export function defaultUsersExportColumns(
  t: (key: AppTranslationKey) => string,
  customColumns?: UserExportColumn[] | null,
): UserExportColumn[] {
  const base: UserExportColumn[] = [
    { id: "name", label: t("users.colUser") },
    { id: "email", label: t("users.fieldContactEmail") },
    { id: "loginEmail", label: t("users.fieldLoginEmail") },
    { id: "role", label: t("users.colRole") },
    { id: "roleSource", label: t("users.colRoleSource") },
    { id: "status", label: t("users.colStatus") },
    { id: "phone", label: t("users.fieldPhone") },
    { id: "twoFactorEnabled", label: t("users.col2fa") },
    { id: "mustChangePassword", label: t("users.colPasswordReset") },
    { id: "lastLogin", label: t("users.colLastLogin") },
    { id: "createdDate", label: t("users.colCreated") },
    { id: "failedLoginAttempts", label: t("users.colFailedLogins") },
  ];
  return mergeCustomUserExportColumns(base, customColumns);
}
