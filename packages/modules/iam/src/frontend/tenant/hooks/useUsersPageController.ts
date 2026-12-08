import { useMemo, useState } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { useModulePermissions, usePermissions } from "../host/usePermissions";
import {
  canAccessRolesAndPermissions,
  normalizeWorkspaceUser,
  USERS_MODULE_MANIFEST,
  type SystemUser,
} from "@mms/contracts";
import { useUsersActivityLogs } from "./useUsersActivityLogs";
import { useUsersPaginated } from "./useUsersListQueries";
import { useUsersDirectoryFilters } from "./useUsersDirectoryFilters";
import { useUsersKeyboardShortcuts } from "./useUsersKeyboardShortcuts";
import { useUsersPageActions } from "./useUsersPageActions";
import { useUserColumnLayout } from "./useUserColumnLayout";
import { useUserActivityColumnLayout } from "./useUserActivityColumnLayout";
import { defaultUsersExportColumns, useUsersExportActions } from "./useUsersExportActions";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { buildUsersWorkTierProps } from "./usersPageWorkTierProps";
import { useUsersModalLayer } from "./useUsersModalLayer";
import { useUsersTabState } from "./useUsersTabState";

export function useUsersPageController() {
  const { t } = useTranslation();
  const { user: authUser } = useAuth();
  const {
    canWrite,
    canDelete,
    canExport,
    canEditSetup,
    canReports: canViewReports,
    canViewSetup,
  } = useModulePermissions(USERS_MODULE_MANIFEST);
  const { can, canAssignRole } = usePermissions();
  const canMessageUsers = can("messaging.write");
  const canViewAudit = can("audit.view");
  // ONE authority for "may assign a workspace role". The host evaluates the same
  // rule the API applies (`users.manage` for the route + authority to assign a
  // role), so the button, the role picker and the endpoint agree for custom roles
  // as well as for admin/super_admin.
  const canAssignWorkspaceRoles = canWrite && canAssignRole("teacher");
  // Roles & Permissions is an admin surface; `useRolesPermissionsController`
  // refuses every write for non-admins, so the tab must not be offered to them.
  const canAccessRoles = canAccessRolesAndPermissions(authUser?.role);
  const [pendingTrashId, setPendingTrashId] = useState<string | null>(null);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const filters = useUsersDirectoryFilters();
  const {
    listPage,
    showDeleted,
    search,
    debouncedSearch,
    roleFilter,
    statusFilter,
    sortField,
    sortDir,
    selectedIds,
  } = filters;

  const {
    USERS_CONFIG_TABS,
    SUB_TABS,
    activeTab,
    setActiveTab,
    activeSubTab,
    setActiveSubTab,
    setConfigSubTab,
    visibleTopTabs,
    effectiveTab,
    effectiveSubTab,
    effectiveConfigTab,
  } = useUsersTabState({
    canAccessRoles,
    canViewSetup,
    canViewReports,
    canViewAudit,
    onResetSelection: filters.clearSelection,
    t,
  });

  const { logs, activityUsers, logsLoadFailed, isLogsLoading, refetchLogs } = useUsersActivityLogs({
    enabled: activeTab === "work" && activeSubTab === "activity",
  });

  const useServerWork = activeTab === "work" && activeSubTab === "users";
  const workPageQuery = useUsersPaginated({
    page: listPage,
    limit: USERS_MODULE_MANIFEST.defaultPageSize,
    search: debouncedSearch,
    role: roleFilter,
    status: statusFilter !== "all" ? statusFilter : undefined,
    sortField,
    sortDir,
    includeDeleted: showDeleted,
    enabled: useServerWork,
  });

  const users = useMemo(
    () =>
      ((workPageQuery.data?.users ?? []) as unknown[]).map((user) =>
        normalizeWorkspaceUser(user as Partial<SystemUser> & { roles?: string[]; role?: string }),
      ),
    [workPageQuery.data?.users],
  );
  // Matching rows for the active filters. The list endpoint's `total` is the
  // FILTERED count (the /metrics car counts the whole workspace), so this card is
  // only meaningful — and only rendered — while a filter is active. In trash mode
  // the metrics describe live accounts, so the two counts are not comparable.
  const shownCount =
    filters.hasActiveFilters && !showDeleted
      ? (workPageQuery.data?.total ?? users.length)
      : undefined;
  const refetchUsers = () => {
    void workPageQuery.refetch();
  };
  const listLoadFailed = workPageQuery.isError;

  const columns = useUserColumnLayout();
  const activityColumns = useUserActivityColumnLayout();

  const exportColumns = useMemo(() => defaultUsersExportColumns(t), [t]);
  const { handleExportCSV, isExporting } = useUsersExportActions({
    tableColumns: exportColumns,
    canExport,
    search,
    roleFilter,
    statusFilter,
    viewingDeleted: showDeleted,
    selectedIds,
  });

  const actorId = authUser?.id ?? "system";
  const actions = useUsersPageActions({
    actorId,
    t,
    // A stale-write conflict is recoverable: reload the directory so the operator
    // re-opens the record against the current version.
    onReloadRequest: () => void workPageQuery.refetch(),
  });

  const {
    setViewing,
    setShowInvite,
    setShowAddUser,
    handleOpenEdit,
    handleOpenPasswordReset,
    handleOpenAddUser,
    handleOpenInviteUser,
    handleMessageUsers,
    modalLayerProps,
  } = useUsersModalLayer({
    authUser,
    canWrite,
    canCreateUsers: canAssignWorkspaceRoles,
    canDelete,
    canMessageUsers,
    users,
    actions,
    t,
    onReloadUser: refetchUsers,
  });

  useUsersKeyboardShortcuts({
    enabled: effectiveTab === "work" && effectiveSubTab === "users",
    selectedCount: selectedIds.length,
    hasActiveFilters: filters.hasActiveFilters,
    clearFilters: filters.clearFilters,
    clearSelection: filters.clearSelection,
    canWrite: canAssignWorkspaceRoles,
    showDeleted,
    onCreate: () => {
      setShowInvite(false);
      setShowAddUser(true);
    },
  });

  const workTierProps = buildUsersWorkTierProps({
    tabs: SUB_TABS,
    activeSubTab: effectiveSubTab,
    users,
    activityUsers,
    logs,
    filters,
    columns,
    activityColumns,
    actions,
    workPageData: workPageQuery.data,
    isWorkPageLoading: workPageQuery.isLoading,
    isWorkPageFetching: workPageQuery.isFetching,
    isLogsLoading,
    listLoadFailed,
    logsLoadFailed,
    canWrite,
    canDelete,
    onSubTabChange: setActiveSubTab,
    onRetryUsers: refetchUsers,
    onRetryLogs: refetchLogs,
    onViewUser: setViewing,
    onEditUser: handleOpenEdit,
    onResetPassword: handleOpenPasswordReset,
    onAddUser: handleOpenAddUser,
    onInviteUser: handleOpenInviteUser,
    onMessageUsers: canMessageUsers ? handleMessageUsers : undefined,
    onRequestDeleteUser: (id: string) => setPendingTrashId(id),
    onRequestBulkDelete: () => setConfirmBulkOpen(true),
    onRequestBulkRestore: () => setConfirmBulkOpen(true),
  });

  const trashDialogProps = {
    pendingTrashId,
    onPendingTrashIdChange: setPendingTrashId,
    confirmBulkOpen,
    onConfirmBulkOpenChange: setConfirmBulkOpen,
    showDeleted,
    selectedCount: selectedIds.length,
    i18nNamespace: "users",
    onConfirmRowTrash: async () => {
      const targetId = pendingTrashId;
      setPendingTrashId(null);
      if (!targetId) return;
      const ok = await actions.handleDeleteUser(targetId);
      if (ok) {
        filters.setSelectedIds((prev) => prev.filter((id) => id !== targetId));
      }
    },
    onConfirmBulkTrash: async () => {
      const idsToProcess = [...selectedIds];
      setConfirmBulkOpen(false);
      if (idsToProcess.length === 0) return;
      const ok = showDeleted
        ? await actions.handleBulkRestore(idsToProcess)
        : await actions.handleBulkDelete(idsToProcess);
      if (ok) {
        filters.clearSelection();
      } else {
        // Partial batch: the rows that succeeded are gone from the dataset, so a
        // selection still listing them describes rows nobody can see. Re-read the
        // list and keep only ids that still exist.
        await workPageQuery.refetch();
        const remaining = new Set(
          ((workPageQuery.data?.users ?? []) as Array<{ id?: unknown }>).map((row) =>
            String(row.id),
          ),
        );
        filters.setSelectedIds((prev) => prev.filter((id) => remaining.has(id)));
      }
    },
  };

  return {
    t,
    canWrite,
    canCreateUsers: canAssignWorkspaceRoles,
    canExport,
    canEditSetup,
    showDeleted,
    shownCount,
    visibleTopTabs,
    effectiveTab,
    effectiveSubTab,
    setActiveTab,
    USERS_CONFIG_TABS,
    effectiveConfigTab,
    setConfigSubTab,
    handleExportCSV,
    isExporting,
    onAddUser: handleOpenAddUser,
    onInviteUser: handleOpenInviteUser,
    refetchUsers,
    refetchLogs,
    workTierProps,
    modalLayerProps,
    trashDialogProps,
  };
}
