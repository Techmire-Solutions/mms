import React, { lazy, useState } from "react";
import { Plus, Calendar, Download, Upload } from "lucide-react";
import { ModuleTierPage } from "./host/ModuleTierPage.js";
import { PageHelpCallout } from "@mms/fe-core/components/PageHelpCallout";
import { Button } from "@mms/ui";
import { SessionsDialogLayer } from "./components/SessionsDialogLayer";
import { SessionsWorkTier } from "./components/SessionsWorkTier";
import { SessionsCommandMetrics } from "./components/SessionsCommandMetrics";
import { useSessionsPageController } from "./hooks/useSessionsPageController";
import { useAcademicTerms } from "./host/useAcademicTerms";

const SessionsReportsTier = lazy(() =>
  import("./host/ModuleReportsTier.js").then((m) => ({ default: m.ModuleReportsTier })),
);
const SessionsSetupTier = lazy(() =>
  import("./components/SessionsSetupTier").then((m) => ({
    default: m.SessionsSetupTier,
  })),
);

export default function Sessions(): React.JSX.Element {
  const c = useSessionsPageController();
  const terms = useAcademicTerms();
  const visibleTier = (id: string) => c.PAGE_TABS.some((tab: any) => tab.id === id);
  const [importOpen, setImportOpen] = useState(false);

  return (
    <ModuleTierPage
      spec={{
        seoTitle: `MMS - ${terms.session.plural}`,
        subtitleKey: "page.sessions.subtitle",
        headerTitle: terms.session.plural,
        headerIcon: Calendar,
        panelIdPrefix: "sessions-tab",
      }}
      tabs={c.PAGE_TABS}
      activeTab={c.activeTab}
      onTabChange={c.setActiveTab}
      headerActions={
        <>
          {c.canExport && !c.showDeleted ? (
            <Button variant="ghost" icon={Download} onClick={() => void c.handleExportCSV()}>
              {c.t("common.export")}
            </Button>
          ) : null}
          {c.canWrite && !c.showDeleted ? (
            <Button variant="outline" icon={Upload} onClick={() => setImportOpen(true)}>
              {c.t("common.import")}
            </Button>
          ) : null}
          {c.canWrite && !c.showDeleted ? (
            <Button variant="primary" icon={Plus} onClick={c.openCreateForm}>
              {c.t("sessions.action.new", { term: terms.session.singular })}
            </Button>
          ) : null}
        </>
      }
      banner={
        <PageHelpCallout
          id="sessions"
          title={c.t("page.sessions.help.title")}
          description={c.t("page.sessions.help.description", { terms: terms.session.plural })}
          steps={[
            c.t("page.sessions.help.step1", { term: terms.session.singular }),
            c.t("page.sessions.help.step2", { term: terms.session.singular }),
            c.t("page.sessions.help.step3"),
            c.t("page.sessions.help.step4"),
          ]}
        />
      }
      metrics={
        <SessionsCommandMetrics
          total={c.shownCount}
          filteredTotal={c.activeTab === "work" ? c.shownCount : undefined}
        />
      }
      tiers={[
        {
          id: "work",
          content: (
            <SessionsWorkTier
              search={c.search}
              filterStatus={c.filterStatus}
              filterType={c.filterType}
              statusOptions={c.statusOptions}
              typeOptions={c.typeOptions}
              statusLabels={c.statusLabels}
              typeLabels={c.typeLabels}
              viewMode={c.viewMode}
              onViewModeChange={c.setViewMode}
              columnLayout={c.columnLayout}
              canWrite={c.canWrite}
              canDelete={c.canDelete}
              showDeleted={c.showDeleted}
              sessions={c.sessions}
              workPageData={c.workPageData}
              isError={c.isError}
              isWorkLoading={c.isWorkLoading}
              isWorkFetching={c.isWorkFetching}
              useServerWork={c.useServerWork}
              canSelectSessions={c.canSelectSessions}
              selectedIds={c.selectedIds}
              allVisibleSelected={c.allVisibleSelected}
              someVisibleSelected={c.someVisibleSelected}
              sortField={c.sortField}
              sortDir={c.sortDir}
              statusConfig={c.statusConfig}
              typeConfig={c.typeConfig}
              onSearchChange={c.setSearch}
              onStatusFilterToggle={(statusOption) =>
                c.toggleFilter(c.filterStatus, c.setFilterStatus, statusOption)
              }
              onTypeFilterToggle={(typeOption) =>
                c.toggleFilter(c.filterType, c.setFilterType, typeOption)
              }
              onClearFilters={c.clearFilters}
              onToggleDeleted={() => c.setShowDeleted((previous) => !previous)}
              onRetry={() => void c.refetch()}
              onCreateSession={c.openCreateForm}
              onOpenDetail={c.setDetailSession}
              onCopy={c.openCopyForm}
              onSort={c.handleSort}
              onToggleSelectAll={c.toggleSelectAll}
              onToggleSelectedSession={c.toggleSelected}
              onRequestDelete={c.setPendingDeleteId}
              onRestore={c.handleRestore}
              onRequestBulkDelete={() => c.setConfirmBulkDeleteOpen(true)}
              onRequestBulkRestore={() => c.setConfirmBulkRestoreOpen(true)}
              onBulkStatusChange={c.handleBulkStatusChange}
              bulkStatusPending={c.bulkStatusPending}
              onClearSelection={c.clearSelection}
              onPageChange={c.setListPage}
              canExport={c.canExport}
              onBulkExport={() => void c.handleBulkExport()}
            />
          ),
        },
        ...(visibleTier("reports")
          ? [{ id: "reports", content: <SessionsReportsTier category="sessions" />, lazy: true }]
          : []),
        ...(visibleTier("setup")
          ? [{ id: "setup", content: <SessionsSetupTier />, lazy: true }]
          : []),
      ]}
      overlays={
        <SessionsDialogLayer
          showForm={c.showForm}
          editSession={c.editSession}
          copySession={c.copySession}
          detailSession={c.detailSession}
          canDelete={c.canDelete}
          pendingDeleteId={c.pendingDeleteId}
          confirmBulkDeleteOpen={c.confirmBulkDeleteOpen}
          confirmBulkRestoreOpen={c.confirmBulkRestoreOpen}
          selectedCount={c.selectedIds.length}
          importOpen={importOpen}
          onCloseImport={() => setImportOpen(false)}
          canWrite={c.canWrite}
          onCloseForm={c.closeForm}
          onSave={c.handleSave}
          onCloseDetail={() => c.setDetailSession(null)}
          onUpdate={c.handleUpdate}
          onEdit={c.openEditForm}
          onRestore={c.handleRestore}
          onPendingDeleteChange={c.setPendingDeleteId}
          onConfirmDelete={c.confirmDelete}
          onBulkDeleteOpenChange={c.setConfirmBulkDeleteOpen}
          onConfirmBulkDelete={c.handleBulkDelete}
          onBulkRestoreOpenChange={c.setConfirmBulkRestoreOpen}
          onConfirmBulkRestore={c.handleBulkRestore}
        />
      }
    />
  );
}
