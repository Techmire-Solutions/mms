import { ModuleTierMotion } from "@mms/ui/app/ModuleTierMotion";
import type {
  ActivityLog,
  ModuleColumnRegistryEntry,
  SystemUser,
  UsersListPageResult,
} from "@mms/contracts";
import { SubTabBar } from "@mms/ui/app/SubTabBar";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { CardSkeleton } from "@mms/ui";
import type { ModuleColumnCustomizerLabels } from "@mms/fe-core/components/ModuleColumnCustomizer";
import type { DataTableColumnLayout } from "@mms/fe-core/components/data-table";
import { useTranslation } from "@mms/fe-core/i18n";
import type { UsersSortField } from "../hooks/useUsersDirectoryFilters";
import { ActivityLogs } from "./ActivityLogs";
import { UsersList } from "./UsersList";

export interface UsersWorkSubTab {
  id: string;
  label: string;
}

export interface UsersWorkTierProps {
  tabs: UsersWorkSubTab[];
  activeSubTab: string;
  users: SystemUser[];
  activityUsers?: SystemUser[];
  workPageData?: UsersListPageResult;
  listPage: number;
  onPageChange: (page: number) => void;
  search: string;
  roleFilter: string;
  statusFilter: string;
  /** Active server sort field/direction (mirrors the list endpoint). */
  sortField: UsersSortField;
  sortDir: "asc" | "desc";
  onSort: (field: UsersSortField) => void;
  onSortDirectionChange: (direction: "asc" | "desc") => void;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  onSearchChange: (value: string) => void;
  onRoleFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  logs: ActivityLog[];
  listLoadFailed: boolean;
  logsLoadFailed: boolean;
  isWorkPageLoading: boolean;
  isWorkPageFetching: boolean;
  isLogsLoading?: boolean;
  canWrite: boolean;
  canDelete: boolean;
  showDeleted: boolean;
  getUserColumnWidth: (key: string) => number | undefined;
  setUserColumnWidth: (key: string, width: number) => void;
  isUserColumnVisible: (key: string) => boolean;
  userColumnRegistry: ModuleColumnRegistryEntry[];
  updateUserColumnLayout: (columnRegistry: ModuleColumnRegistryEntry[]) => void;
  onResetLayout?: () => void;
  userColumnCustomizerLabels: ModuleColumnCustomizerLabels;
  activityColumnLayout?: DataTableColumnLayout;
  onSubTabChange: (subTab: string) => void;
  onRetryUsers: () => void;
  onRetryLogs: () => void;
  onViewUser: (user: SystemUser) => void;
  onEditUser: (user: SystemUser) => void;
  onDeleteUser: (id: string) => void;
  onRestoreUser: (id: string) => void;
  onBulkDeleteUsers: (ids: string[]) => void;
  onBulkRestoreUsers: (ids: string[]) => void;
  onResetPassword: (user: SystemUser) => void;
  onAddUser: () => void;
  onInviteUser: () => void;
  onMessageUsers?: (channel: "sms" | "whatsapp" | "email", users: SystemUser[]) => void;
  onToggleDeleted: (next: boolean) => void;
}

export function UsersWorkTier({
  tabs,
  activeSubTab,
  users,
  activityUsers,
  workPageData,
  listPage,
  onPageChange,
  search,
  roleFilter,
  statusFilter,
  sortField,
  sortDir,
  onSort,
  onSortDirectionChange,
  selectedIds,
  onSelectedIdsChange,
  onSearchChange,
  onRoleFilterChange,
  onStatusFilterChange,
  logs,
  listLoadFailed,
  logsLoadFailed,
  isWorkPageLoading,
  isWorkPageFetching,
  isLogsLoading,
  canWrite,
  canDelete,
  showDeleted,
  getUserColumnWidth,
  setUserColumnWidth,
  isUserColumnVisible,
  userColumnRegistry,
  updateUserColumnLayout,
  onResetLayout,
  userColumnCustomizerLabels,
  activityColumnLayout,
  onSubTabChange,
  onRetryUsers,
  onRetryLogs,
  onViewUser,
  onEditUser,
  onDeleteUser,
  onRestoreUser,
  onBulkDeleteUsers,
  onBulkRestoreUsers,
  onResetPassword,
  onAddUser,
  onInviteUser,
  onMessageUsers,
  onToggleDeleted,
}: UsersWorkTierProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <>
      {/* `underline` keeps the Work sub-navigation visually distinct from the
          tier tab strip directly above it. A single sub-tab has nothing to switch
          between, so the bar is not rendered at all. */}
      {tabs.length > 1 ? (
        <SubTabBar
          tabs={tabs.map((tab) => ({ key: tab.id, label: tab.label }))}
          value={activeSubTab}
          onChange={onSubTabChange}
          variant="underline"
        />
      ) : null}

      <ModuleTierMotion
        tier={`work-${activeSubTab}`}
        className="space-y-4"
        aria-busy={activeSubTab === "users" && isWorkPageFetching ? true : undefined}
      >
        {activeSubTab === "users" && (
          <UsersList
            users={users}
            workPageData={workPageData}
            listPage={listPage}
            onPageChange={onPageChange}
            search={search}
            roleFilter={roleFilter}
            statusFilter={statusFilter}
            sortField={sortField}
            sortDir={sortDir}
            onSort={onSort}
            onSortDirectionChange={onSortDirectionChange}
            selectedIds={selectedIds}
            onSelectedIdsChange={onSelectedIdsChange}
            onSearchChange={onSearchChange}
            onRoleFilterChange={onRoleFilterChange}
            onStatusFilterChange={onStatusFilterChange}
            onView={onViewUser}
            onEdit={onEditUser}
            onDelete={onDeleteUser}
            onRestore={onRestoreUser}
            onBulkDelete={onBulkDeleteUsers}
            onBulkRestore={onBulkRestoreUsers}
            onResetPassword={onResetPassword}
            onAddUser={onAddUser}
            onInviteUser={onInviteUser}
            onMessage={onMessageUsers}
            canWrite={canWrite}
            canDelete={canDelete}
            showDeleted={showDeleted}
            onToggleDeleted={onToggleDeleted}
            isLoading={isWorkPageLoading}
            isError={listLoadFailed}
            isFetching={isWorkPageFetching}
            onRetry={onRetryUsers}
            getColumnWidth={getUserColumnWidth}
            onColumnResize={setUserColumnWidth}
            isColumnVisible={isUserColumnVisible}
            columnRegistry={userColumnRegistry}
            updateUserColumnLayout={updateUserColumnLayout}
            onResetLayout={onResetLayout}
            customizerLabels={userColumnCustomizerLabels}
          />
        )}

        {activeSubTab === "activity" && logsLoadFailed && (
          <ErrorState
            title={t("users.loadFailed")}
            description={t("users.loadFailedHint")}
            onRetry={onRetryLogs}
          />
        )}

        {activeSubTab === "activity" && !logsLoadFailed && isLogsLoading && (
          <CardSkeleton count={3} />
        )}

        {activeSubTab === "activity" && !logsLoadFailed && !isLogsLoading && (
          <ActivityLogs
            logs={logs}
            users={activityUsers ?? users}
            columnLayout={activityColumnLayout}
          />
        )}
      </ModuleTierMotion>
    </>
  );
}
