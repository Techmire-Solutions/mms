import React from "react";
import { Download, Globe, RefreshCw } from "lucide-react";
import { getAppDomain } from "@/lib/config/tenantConfig";
import { useTranslation } from "@mms/fe-core/i18n";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";
import { usePlatformWorkspaces } from "@/platform/features/workspaces/hooks/usePlatformWorkspaces";
import { usePlatformWorkspaceMetrics } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceMetrics";
import { useWorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { usePlatformWorkspaceDescriptor } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceDescriptor";
import { useDescriptorColumnLayout } from "@mms/fe-core/hooks/useDescriptorColumnLayout";
import { Button, DETAIL_SECTION_TITLE, EmptyState } from "@mms/ui";
import { ModuleWorkListStateShell } from "@mms/fe-core/components/ModuleWorkListStateShell";
import { PlatformWorkspaceDialogs } from "@/platform/features/workspaces/components/PlatformWorkspaceDialogs";
import { PlatformWorkspaceToolbar } from "@/platform/features/workspaces/components/PlatformWorkspaceToolbar";
import { usePlatformWorkspaceUrlState } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceUrlState";
import { downloadWorkspacesCsv } from "@/platform/features/workspaces/lib/platformWorkspaceListData";
import { PlatformWorkspaceDirectoryView } from "@/platform/features/workspaces/components/PlatformWorkspaceDirectoryView";
import { useWorkspaceDeleteState } from "@/platform/features/workspaces/hooks/useWorkspaceDeleteState";
import { usePlatformWorkspaceModalState } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceModalState";
import { usePlatformWorkspaceSelection } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceSelection";
import { PlatformWorkspaceBulkDock } from "@/platform/features/workspaces/components/PlatformWorkspaceBulkDock";
import { usePlatformWorkspaceListActions } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceListActions";

/**
 * Workspace list with enable/disable, modules, break-glass admin tools, and super-user delete.
 */
export default function PlatformWorkspaceList(): React.JSX.Element {
  const { t } = useTranslation();
  const { isSuperUser } = usePlatformPermissions();
  const appDomain = getAppDomain();

  const {
    search,
    statusFilter,
    sortField,
    sortDirection,
    page,
    pageSize,
    setSearch,
    setStatusFilter,
    toggleSort,
    setPage,
    isFiltered,
    handleClearFilters,
  } = usePlatformWorkspaceUrlState();

  const sortFieldApi = sortField === "name" ? ("name" as const) : sortField;

  const {
    data: workspaces,
    total: filteredTotal,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = usePlatformWorkspaces({
    page,
    limit: pageSize,
    search: search || undefined,
    status: statusFilter,
    sortField: sortFieldApi,
    sortDir: sortDirection,
  });

  const { data: metrics } = usePlatformWorkspaceMetrics();

  const descriptor = usePlatformWorkspaceDescriptor();
  const columnLayout = useDescriptorColumnLayout("platform.workspaces", descriptor);
  const { viewMode, setViewMode } = useWorkDirectoryViewMode();
  const deleteState = useWorkspaceDeleteState();
  const modalState = usePlatformWorkspaceModalState();
  const listActions = usePlatformWorkspaceListActions();

  const items = workspaces ?? [];
  const selection = usePlatformWorkspaceSelection(items);

  const totalCount = metrics?.total ?? filteredTotal;
  const activeCount = metrics?.active ?? 0;
  const inactiveCount = metrics?.inactive ?? 0;

  return (
    <div className="space-y-6 w-full text-start pb-24 scroll-pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={`${DETAIL_SECTION_TITLE} text-balance`}>{t("platform.manageMadrasas")}</h2>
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
            onClick={() => downloadWorkspacesCsv(items)}
            disabled={filteredTotal === 0}
            title={t("platform.exportWorkspacesCsv")}
          >
            {t("platform.exportWorkspacesCsv")}
          </Button>
        </div>
      </div>

      <PlatformWorkspaceToolbar
        shownCount={filteredTotal}
        totalCount={totalCount}
        activeCount={activeCount}
        inactiveCount={inactiveCount}
        search={search}
        onSearchChange={setSearch}
        isSearching={isFetching}
        hasActiveFilters={isFiltered}
        onClearFilters={handleClearFilters}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        sortField={sortField}
        sortDirection={sortDirection}
        onToggleSort={toggleSort}
        columnLayout={columnLayout}
      />

      <ModuleWorkListStateShell
        isError={isError}
        isLoading={isLoading}
        isFetching={isFetching}
        onRetry={() => void refetch()}
        errorTitle={t("platform.loadFailed")}
        errorHint={t("platform.loadFailedHint")}
        viewMode={viewMode}
        skeletonColumnCount={5}
        useServerWork
        pageData={{
          page,
          total: filteredTotal,
          limit: pageSize,
          hasMore: page * pageSize < filteredTotal,
        }}
        onPageChange={setPage}
        i18nNamespace="platform"
        showPagination={filteredTotal > pageSize}
        loadingLabel={t("common.loading")}
      >
        {filteredTotal === 0 ? (
          <div className="bg-card border border-border/40 rounded-xl p-6">
            <EmptyState
              icon={Globe}
              title={isFiltered ? t("platform.noSearchResults") : t("apex.noMadrasasYet")}
              action={
                isFiltered ? (
                  <Button variant="outline" onClick={handleClearFilters}>
                    {t("common.clearFilters")}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <PlatformWorkspaceDirectoryView
            viewMode={viewMode}
            workspaces={items}
            descriptor={descriptor}
            columnLayout={columnLayout}
            appDomain={appDomain}
            sortField={sortField}
            sortDirection={sortDirection}
            onToggleSort={toggleSort}
            togglePending={listActions.togglePending}
            deletePending={deleteState.deletePending}
            targetWorkspaceSubdomain={deleteState.targetWorkspace?.subdomain}
            onToggleEnabled={listActions.handleToggleEnabled}
            onToggleEmailVerification={listActions.handleToggleEmailVerification}
            onOpenModules={modalState.handleOpenModules}
            onOpenDelete={isSuperUser ? deleteState.handleOpenDelete : undefined}
            onOpenResetPassword={modalState.handleOpenResetPassword}
            onOpenCreateAdmin={modalState.handleOpenCreateAdmin}
            onOpenRename={modalState.handleOpenRename}
            onInspect={modalState.handleOpenInspect}
            selectedSubdomains={selection.selectedSubdomains}
            onToggleSelect={selection.toggleSelect}
            onToggleSelectAll={() => selection.toggleSelectAll(items)}
          />
        )}
      </ModuleWorkListStateShell>

      <PlatformWorkspaceDialogs
        appDomain={appDomain}
        deleteState={deleteState}
        modalState={modalState}
        descriptor={descriptor}
      />

      <PlatformWorkspaceBulkDock
        selectedCount={selection.selectedCount}
        selectedWorkspaces={selection.selectedWorkspaces}
        onClearSelection={selection.clearSelection}
        onBulkEnable={listActions.handleBulkEnable}
        onBulkDisable={listActions.handleBulkDisable}
        busy={listActions.togglePending}
      />
    </div>
  );
}
