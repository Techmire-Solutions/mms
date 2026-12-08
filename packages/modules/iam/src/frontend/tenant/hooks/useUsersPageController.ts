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
  const { can } = usePermissions();
  const canMessageUsers = can("messaging.write");
  const canViewAudit = can("audit.view");
  // Creating or inviting always assigns a role, which only admin/super_admin can
  // do; a bare `users.manage` holder would otherwise hit an empty role picker.
  const canCreateUsers = canWrite && canAccessRolesAndPermissions(authUser?.role);
  const canAccessRoles =
    canAccessRolesAndPermissions(authUser?.role) || can("users.manage") || canViewSetup;
  const [pendingTrashId, setPendingTrashId] = useState<string | null>(null);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const filters = useUsersDirectoryFilters();
  const { listPage, showDeleted, search, debouncedSearch, roleFilter, statusFilter, selectedIds } =
    filters;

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
  const shownCount = workPageQuery.data?.total ?? users.length;
  const listLoadFailed = workPageQuery.isError;

  const columns = useUserColumnLayout();
  const activityColumns = useUserActivityColumnLayout();

  const exportColumns = useMemo(() => defaultUsersExportColumns(t), [t]);
  const { handleExportCSV } = useUsersExportActions({
    tableColumns: exportColumns,
    canExport,
    search,
    roleFilter,
    statusFilter,
    viewingDeleted: showDeleted,
    selectedIds,
  });

  const actorId = authUser?.id ?? "system";
  const actions = useUsersPageActions({ actorId, t });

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
    canCreateUsers,
    canDelete,
    canMessageUsers,
    users,
    actions,
    t,
  });

  useUsersKeyboardShortcuts({
    enabled: effectiveTab === "work" && effectiveSubTab === "users",
    selectedCount: selectedIds.length,
    hasActiveFilters: filters.hasActiveFilters,
    clearFilters: filters.clearFilters,
    clearSelection: filters.clearSelection,
    canWrite: canCreateUsers,
    showDeleted,
    onCreate: () => {
      setShowInvite(false);
      setShowAddUser(true);
    },
  });

  const refetchUsers = () => {
    void workPageQuery.refetch();
  };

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
      }
    },
  };

  return {
    t,
    canWrite,
    canCreateUsers,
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
    onAddUser: handleOpenAddUser,
    onInviteUser: handleOpenInviteUser,
    refetchUsers,
    refetchLogs,
    workTierProps,
    modalLayerProps,
    trashDialogProps,
  };
}
