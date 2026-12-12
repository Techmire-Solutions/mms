import React, { Suspense, lazy, useCallback, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ClipboardList } from "lucide-react";
import { ModulePageShell } from "@mms/fe-core/components/ModulePageShell";
import { ModuleTierMotion } from "@mms/ui/app/ModuleTierMotion";
import { ResponsiveAccordionTabs } from "@mms/fe-core/components/ResponsiveAccordionTabs";
import RouteStatusFallback from "@mms/fe-core/routing/RouteStatusFallback";
import { EnrollmentsCommandMetrics } from "./components/EnrollmentsCommandMetrics";
import { EnrollmentsPageModals } from "./components/EnrollmentsPageModals";
import { EnrollmentsWorkTier } from "./components/EnrollmentsWorkTier";
import { EnrollmentsPageHeaderActions } from "./components/EnrollmentsPageHeaderActions";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { ENROLLMENTS_MODULE_MANIFEST } from "@mms/contracts";
import { useEnrollmentsPageState } from "./hooks/useEnrollmentsPageState";

const EnrollmentsReportsTier = lazy(() =>
  import("./host/ModuleReportsTier").then((m) => ({ default: m.ModuleReportsTier })),
);
const EnrollmentsSetupTier = lazy(() =>
  import("./components/EnrollmentsSetupTier").then((m) => ({
    default: m.EnrollmentsSetupTier,
  })),
);

/**
 * Enrollments management — Work | Reports | Setup.
 */
export default function EnrollmentsPage() {
  const pageState = useEnrollmentsPageState();
  const [importOpen, setImportOpen] = useState(false);
  const [setupDirty, setSetupDirty] = useState(false);
  const {
    t,
    SUB_TABS,
    TABS,
    tab,
    setTab,
    activeSubTab,
    setActiveSubTab,
    canWriteEnrollments,
    canDelete,
    canExport,
    canSelectEnrollments,
    directoryFilters,
    enrollments,
    filteredCount,
    isWorkPageError,
    refetchWorkPage,
    setViewing,
    setShowWizard,
    setPendingDeleteId,
    setConfirmBulkDeleteOpen,
    setConfirmBulkRestoreOpen,
    columnLayout,
    selection,
    exportActions,
    pageActions,
  } = pageState;

  const {
    listPage,
    setListPage,
    showDeleted,
    setShowDeleted,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    sessionFilter,
    setSessionFilter,
  } = directoryFilters;

  const {
    selectedIds,
    allVisibleSelected,
    someVisibleSelected,
    toggleSelectAll,
    toggleSelected,
    clearSelection,
  } = selection;

  const { handleExportCSV, handleBulkExport } = exportActions;
  const { handleCancel, handleRestore, handleBulkCancel } = pageActions;
  const handleOpenWizard = useCallback(() => {
    setTab("work");
    setShowWizard(true);
  }, [setShowWizard, setTab]);
  const handleOpenImport = useCallback(() => setImportOpen(true), []);
  const handleClearFilters = useCallback(() => {
    setStatusFilter("all");
    setSessionFilter("all");
    setSearch("");
  }, [setSearch, setSessionFilter, setStatusFilter]);

  return (
    <ModulePageShell
      seoTitle={`MMS - ${t("nav.enrollments")}`}
      seoDescription={t("page.enrollments.subtitle")}
      headerIcon={ClipboardList}
      headerTitle={t("nav.enrollments")}
      headerSubtitle={t("page.enrollments.subtitle")}
      headerActions={
        <EnrollmentsPageHeaderActions
          canExport={canExport}
          canWriteEnrollments={canWriteEnrollments}
          showDeleted={showDeleted}
          t={t}
          onExport={() => void handleExportCSV()}
          onImport={handleOpenImport}
          onNew={handleOpenWizard}
        />
      }
      metricsStrip={<EnrollmentsCommandMetrics total={filteredCount} shown={filteredCount} />}
    >
      <ResponsiveAccordionTabs
        tabs={TABS}
        activeTab={tab}
        onTabChange={(nextTab) => {
          if (
            tab === "setup" &&
            nextTab !== "setup" &&
            setupDirty &&
            !window.confirm(t("enrollments.setup.unsavedPreferencesWarning"))
          ) {
            return;
          }
          setSetupDirty(false);
          setTab(nextTab);
        }}
        panelIdPrefix="enrollments-tab"
      >
        <AnimatePresence mode="wait">
          <ModuleTierMotion
            tier={tab + "-" + activeSubTab + (showDeleted ? "-trash" : "")}
            className="space-y-4"
          >
            {tab === "reports" && (
              <ErrorBoundary>
                <Suspense fallback={<RouteStatusFallback />}>
                  <EnrollmentsReportsTier category="enrollments" />
                </Suspense>
              </ErrorBoundary>
            )}

            {tab === "work" && (
              <div className="space-y-5">
                <EnrollmentsWorkTier
                  activeSubTab={activeSubTab}
                  subTabs={SUB_TABS}
                  enrollments={enrollments}
                  total={filteredCount}
                  page={listPage}
                  pageSize={ENROLLMENTS_MODULE_MANIFEST.defaultPageSize}
                  search={search}
                  statusFilter={statusFilter}
                  sessionFilter={sessionFilter}
                  canWrite={canWriteEnrollments}
                  canDelete={canDelete}
                  canExport={canExport}
                  canSelectEnrollments={canSelectEnrollments}
                  showDeleted={showDeleted}
                  selectedIds={selectedIds}
                  allVisibleSelected={allVisibleSelected}
                  someVisibleSelected={someVisibleSelected}
                  isWorkListError={isWorkPageError}
                  loadFailedTitle={t("enrollments.loadFailed")}
                  onSubTabChange={setActiveSubTab}
                  onRetry={() => void refetchWorkPage()}
                  onShowDeletedChange={setShowDeleted}
                  onSearchChange={setSearch}
                  onStatusFilterChange={setStatusFilter}
                  onSessionFilterChange={setSessionFilter}
                  onClearFilters={handleClearFilters}
                  onPageChange={setListPage}
                  onView={setViewing}
                  onCopy={(enrollment) => {
                    pageState.setCopyEnrollmentDraft({
                      sessionId: enrollment.sessionId,
                      classId: enrollment.classId,
                      sectionId: enrollment.sectionId ?? undefined,
                      notes: enrollment.notes ?? undefined,
                    });
                    setShowWizard(true);
                  }}
                  onCancel={handleCancel}
                  onDeleteRequest={setPendingDeleteId}
                  onRestore={handleRestore}
                  onToggleSelectAll={toggleSelectAll}
                  onToggleSelectedEnrollment={toggleSelected}
                  onClearSelection={clearSelection}
                  onRequestBulkDelete={() => setConfirmBulkDeleteOpen(true)}
                  onRequestBulkRestore={() => setConfirmBulkRestoreOpen(true)}
                  onRequestBulkCancel={() => handleBulkCancel(selectedIds)}
                  onBulkExport={() => void handleBulkExport()}
                  columnProps={{
                    isColumnVisible: columnLayout.isColumnVisible,
                    getColumnWidth: columnLayout.getColumnWidth,
                    onColumnResize: columnLayout.setColumnWidth,
                    columnCustomizer: {
                      columnRegistry: columnLayout.columnRegistry,
                      updateUserColumnLayout: columnLayout.updateUserColumnLayout,
                      onResetLayout: columnLayout.resetColumnLayout,
                      labels: columnLayout.customizerLabels,
                    },
                  }}
                />
              </div>
            )}

            {tab === "setup" && (
              <ErrorBoundary>
                <Suspense fallback={<RouteStatusFallback />}>
                  <EnrollmentsSetupTier onPrefsDirtyChange={setSetupDirty} />
                </Suspense>
              </ErrorBoundary>
            )}
          </ModuleTierMotion>
        </AnimatePresence>
      </ResponsiveAccordionTabs>

      <EnrollmentsPageModals
        pageState={pageState}
        importOpen={importOpen}
        onCloseImport={() => setImportOpen(false)}
      />
    </ModulePageShell>
  );
}
