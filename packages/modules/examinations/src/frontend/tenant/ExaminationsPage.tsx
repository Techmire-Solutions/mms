import React from "react";
import { ModuleDrawerLoadingSkeleton } from "@mms/fe-core/components/ModuleOverlayLoadingChrome";
import { AnimatePresence } from "framer-motion";
import { Layers } from "lucide-react";
import { ModulePageShell } from "@mms/fe-core/components/ModulePageShell";
import { ModuleTierMotion } from "@mms/ui/app/ModuleTierMotion";
import { ResponsiveAccordionTabs } from "@mms/fe-core/components/ResponsiveAccordionTabs";
import RouteStatusFallback from "@mms/fe-core/routing/RouteStatusFallback";
import { examinationsTransferSchema } from "@mms/contracts";
import { useGenericModuleExport } from "./host/useGenericModuleExport";
import { ExaminationsCommandMetrics } from "./components/ExaminationsCommandMetrics";
import { ExaminationsModalLayer } from "./components/ExaminationsModalLayer";
import { ExaminationsPageActions } from "./components/ExaminationsPageActions";
import { ExaminationsWorkTier } from "./components/ExaminationsWorkTier";
import { ExaminationsCsvImportDialog } from "./components/ExaminationsCsvImportDialog";
import { useExaminationsPageController } from "./hooks/useExaminationsPageController";

const ExaminationDetail: React.ComponentType<any> = React.lazy(() =>
  import("./components/ExaminationDetail").then((m: any) => ({
    default: m.ExaminationDetail,
  })),
);

const ExaminationsReportsTier: React.ComponentType<any> = React.lazy(() =>
  import("./components/ExaminationsReportsTier").then((m: any) => ({
    default: m.ExaminationsReportsTier,
  })),
);
const ExaminationsSetupTier: React.ComponentType<any> = React.lazy(() =>
  import("./components/ExaminationsSetupTier").then((m: any) => ({
    default: m.ExaminationsSetupTier,
  })),
);

/**
 * Examinations — formal exams, marking, and results. Work | Reports | Setup.
 */
export default function Examinations(): React.JSX.Element {
  const c = useExaminationsPageController();
  const [importOpen, setImportOpen] = React.useState(false);
  const [setupDirty, setSetupDirty] = React.useState(false);
  const { handleExport, isExporting } = useGenericModuleExport({
    path: "/api/examinations/export/csv",
    filename: "examinations.csv",
    auditPath: "/api/examinations/export-audit",
    columns: examinationsTransferSchema.exportColumns,
    canExport: c.canWrite,
  });

  return (
    <ModulePageShell
      seoTitle={`MMS - ${c.t("nav.examinations")}`}
      seoDescription={c.t("page.examinations.subtitle")}
      headerIcon={Layers}
      headerTitle={c.t("nav.examinations")}
      headerSubtitle={c.t("page.examinations.subtitle")}
      headerActions={
        <ExaminationsPageActions
          canWrite={c.canWrite}
          canManage={c.canDelete}
          canExport={c.canWrite}
          isExporting={isExporting}
          showDeleted={c.showDeleted}
          onEnterMarks={() => c.setShowMarksModal(true)}
          onCreateExam={c.openCreateExam}
          onImport={() => setImportOpen(true)}
          onExport={handleExport}
        />
      }
      metricsStrip={<ExaminationsCommandMetrics total={c.exams.length} shown={c.filteredCount} />}
    >
      <ResponsiveAccordionTabs
        tabs={c.PAGE_TABS}
        activeTab={c.effectiveTab}
        onTabChange={(tab: any) => {
          if (
            c.effectiveTab === "setup" &&
            tab !== "setup" &&
            setupDirty &&
            !window.confirm(c.t("examinations.setup.unsavedPreferencesWarning"))
          ) {
            return;
          }
          setSetupDirty(false);
          c.setActiveTab(tab);
        }}
        panelIdPrefix="examinations-tab"
      >
        <AnimatePresence mode="wait">
          <ModuleTierMotion
            tier={`${c.effectiveTab}-${c.effectiveSubTab}-${String(c.showDeleted)}`}
            className="space-y-4"
          >
            {c.effectiveTab === "setup" && (
              <React.Suspense fallback={<RouteStatusFallback />}>
                <ExaminationsSetupTier onPrefsDirtyChange={setSetupDirty} />
              </React.Suspense>
            )}

            {c.effectiveTab === "reports" && (
              <React.Suspense fallback={<RouteStatusFallback />}>
                <ExaminationsReportsTier />
              </React.Suspense>
            )}

            {c.effectiveTab === "work" && (
              <div className="space-y-5">
                <ExaminationsWorkTier
                  tabs={c.OPS_SUB_TABS}
                  activeSubTab={c.effectiveSubTab}
                  showDeleted={c.showDeleted}
                  listLoadFailed={c.listLoadFailed}
                  canDelete={c.canDelete}
                  createExamKey={c.createExamKey}
                  exams={c.exams}
                  examResults={c.examResults}
                  resultsTruncated={c.resultsTruncated}
                  examColumnLayout={c.examColumnLayout}
                  resultsColumnLayout={c.resultsColumnLayout}
                  onSubTabChange={c.setActiveSubTab}
                  onToggleDeleted={() => c.setShowDeleted((prev: any) => !prev)}
                  onRetry={c.refetchExams}
                  onDelete={c.handleDeleteExam}
                  onRestore={c.handleRestoreExam}
                  onBulkDelete={c.handleBulkDelete}
                  onBulkRestore={c.handleBulkRestore}
                  onNew={() => {
                    c.setCopyExamDraft(null);
                    c.setEditExam(null);
                    c.setShowExamForm(true);
                  }}
                  onEdit={(exam: any) => {
                    c.setCopyExamDraft(null);
                    c.setEditExam(exam);
                    c.setShowExamForm(true);
                  }}
                  onCopy={(exam: any) => {
                    c.setEditExam(null);
                    c.setCopyExamDraft({
                      ...exam,
                      id: undefined,
                      status: "scheduled",
                      createdAt: undefined,
                      updatedAt: undefined,
                      deletedAt: undefined,
                    });
                    c.setShowExamForm(true);
                  }}
                  onFilteredCountChange={c.setFilteredCount}
                  onRowClick={(id: any) => {
                    const e = c.exams.find((ex: any) => ex.id === id);
                    if (e) c.setActiveExam(e);
                  }}
                />
              </div>
            )}
          </ModuleTierMotion>
        </AnimatePresence>

        <AnimatePresence>
          {c.activeExam && (
            <React.Suspense fallback={<ModuleDrawerLoadingSkeleton />}>
              <ExaminationDetail
                exam={c.activeExam}
                onClose={() => c.setActiveExam(null)}
                onEdit={(exam: any) => {
                  c.setActiveExam(null);
                  c.setEditExam(exam);
                  c.setShowExamForm(true);
                }}
                canDelete={c.canDelete}
                onRestore={c.handleRestoreExam}
              />
            </React.Suspense>
          )}
        </AnimatePresence>
      </ResponsiveAccordionTabs>

      <ExaminationsModalLayer
        canWrite={c.canWrite}
        showDeleted={c.showDeleted}
        showExamForm={c.showExamForm}
        showMarksModal={c.showMarksModal}
        editExam={c.editExam}
        copyExamDraft={c.copyExamDraft}
        exams={c.exams}
        examResults={c.examResults}
        onCloseExamForm={() => {
          c.setShowExamForm(false);
          c.setEditExam(null);
          c.setCopyExamDraft(null);
        }}
        onSaveExam={c.handleSaveExam}
        onCloseMarks={() => c.setShowMarksModal(false)}
        onSaveResults={c.handleSaveResults}
      />

      <ExaminationsCsvImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        canWrite={c.canWrite}
      />
    </ModulePageShell>
  );
}
