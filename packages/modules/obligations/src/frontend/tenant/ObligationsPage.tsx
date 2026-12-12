import React, { Suspense, lazy } from "react";
import { AnimatePresence } from "framer-motion";
import { Scale } from "lucide-react";
import { ModulePageShell } from "@mms/fe-core/components/ModulePageShell";
import { ModuleTierMotion } from "@mms/ui/app/ModuleTierMotion";
import { ResponsiveAccordionTabs } from "@mms/fe-core/components/ResponsiveAccordionTabs";
import RouteStatusFallback from "@mms/fe-core/routing/RouteStatusFallback";
import { obligationsTransferSchema } from "@mms/contracts";
import { useGenericModuleExport } from "./host/useGenericModuleExport";
import { ObligationsModalLayer } from "./components/ObligationsModalLayer";
import { ObligationsPageActions } from "./components/ObligationsPageActions";
import { ObligationsWorkTier } from "./components/ObligationsWorkTier";
import { ObligationsCommandMetrics } from "./components/ObligationsCommandMetrics";
import { ObligationsCsvImportDialog } from "./components/ObligationsCsvImportDialog";
import { useObligationsPageController } from "./hooks/useObligationsPageController";

const ObligationsReportsTier: React.ComponentType<any> = lazy(() =>
  import("./host/ReportChartCard").then((m: any) => ({ default: m.ReportChartCard })),
);
const ObligationsSetupTier: React.ComponentType<any> = lazy(() =>
  import("./components/ObligationsSetupTier").then((m: any) => ({
    default: m.ObligationsSetupTier,
  })),
);

/**
 * Obligations — Khums, Zakat, and collections. Work | Reports | Setup.
 */
export default function Obligations() {
  const c = useObligationsPageController();
  const [importOpen, setImportOpen] = React.useState(false);
  const { handleExport, isExporting } = useGenericModuleExport({
    path: "/api/obligations/export/csv",
    filename: "obligations.csv",
    auditPath: "/api/obligations/export-audit",
    columns: obligationsTransferSchema.exportColumns,
    canExport: c.canWrite,
  });

  return (
    <ModulePageShell
      seoTitle={`MMS - ${c.t("nav.obligations")}`}
      seoDescription={c.t("page.obligations.subtitle")}
      headerIcon={Scale}
      headerTitle={c.t("nav.obligations")}
      headerSubtitle={c.t("page.obligations.subtitle")}
      headerActions={
        <ObligationsPageActions
          canWrite={c.canWrite}
          canExport={c.canWrite}
          isExporting={isExporting}
          showDeleted={c.showDeleted}
          onCreate={() => {
            c.setCopyCollectionDraft(null);
            c.setShowForm(true);
          }}
          onImport={() => setImportOpen(true)}
          onExport={handleExport}
        />
      }
      metricsStrip={
        <ObligationsCommandMetrics total={c.collections.length} shown={c.filteredCount} />
      }
    >
      <ResponsiveAccordionTabs
        tabs={c.PAGE_TABS}
        activeTab={c.effectiveTab}
        onTabChange={c.setActiveTab}
        panelIdPrefix="obligations-tab"
      >
        <AnimatePresence mode="wait">
          <ModuleTierMotion
            tier={
              c.effectiveTab +
              "-" +
              (c.effectiveTab === "setup" ? c.effectiveConfigTab : String(c.showDeleted))
            }
            className="space-y-4"
          >
            {c.effectiveTab === "reports" && (
              <Suspense fallback={<RouteStatusFallback />}>
                <ObligationsReportsTier category="obligations" />
              </Suspense>
            )}

            {c.effectiveTab === "work" && (
              <div className="space-y-5">
                <ObligationsWorkTier
                  collections={c.collections}
                  obligationTypes={c.obligationTypes}
                  reps={c.reps}
                  mujtahids={c.mujtahids}
                  listLoadFailed={c.listLoadFailed}
                  listLoading={c.listLoading}
                  canWrite={c.canWrite}
                  canDelete={c.canDelete}
                  showDeleted={c.showDeleted}
                  canWriteMessaging={c.canWriteMessaging}
                  columnLayout={c.columnLayout}
                  onAddNew={() => {
                    c.setCopyCollectionDraft(null);
                    c.setShowForm(true);
                  }}
                  onView={c.setViewCollection}
                  onCopy={c.handleCopyCollection}
                  onFilteredCountChange={c.setFilteredCount}
                  onToggleShowDeleted={() => c.setShowDeleted((prev: any) => !prev)}
                  onDelete={c.handleDelete}
                  onRestore={c.handleRestore}
                  onBulkDelete={c.handleBulkDelete}
                  onBulkRestore={c.handleBulkRestore}
                  onRetry={c.refetchCollections}
                  onMessage={c.handleMessageCollections}
                  onViewVoucher={c.setVoucherCollection}
                  selectedIds={c.collectionSelection.selectedIds}
                  onToggleSelectedCollection={c.collectionSelection.toggleSelected}
                  onToggleSelectAll={c.collectionSelection.toggleSelectAll}
                  onClearSelection={c.collectionSelection.clearSelection}
                />
              </div>
            )}

            {c.effectiveTab === "setup" && (
              <Suspense fallback={<RouteStatusFallback />}>
                <ObligationsSetupTier
                  tabs={c.CONFIG_SUB_TABS}
                  activeTab={c.effectiveConfigTab}
                  canEditSetup={c.canEditSetup}
                  obligationTypes={c.obligationTypes}
                  mujtahids={c.mujtahids}
                  reps={c.reps}
                  wakalaTypes={c.wakalaTypes}
                  distributions={c.distributions}
                  onTabChange={c.setActiveConfigTab}
                  onChangeTypes={(next: any) =>
                    c.runSetupSave(() => c.replaceTypes.mutateAsync(next))
                  }
                  onChangeMujtahids={(next: any) =>
                    c.runSetupSave(() => c.replaceMujtahids.mutateAsync(next))
                  }
                  onChangeReps={(next: any) =>
                    c.runSetupSave(() => c.replaceReps.mutateAsync(next))
                  }
                  onChangeWakala={(next: any) =>
                    c.runSetupSave(() => c.replaceWakala.mutateAsync(next))
                  }
                  onChangeDistributions={(next: any) =>
                    c.runSetupSave(() => c.replaceDistributions.mutateAsync(next))
                  }
                  onSaveWakalaAggregate={
                    c.canEditSetup
                      ? (input: any) =>
                          c.runSetupSave(() => c.replaceWakalaAggregate.mutateAsync(input))
                      : undefined
                  }
                />
              </Suspense>
            )}
          </ModuleTierMotion>
        </AnimatePresence>
      </ResponsiveAccordionTabs>

      <ObligationsModalLayer
        showForm={c.showForm}
        initialDraft={c.copyCollectionDraft}
        canWrite={c.canWrite}
        showDeleted={c.showDeleted}
        canDelete={c.canDelete}
        viewCollection={c.viewCollection}
        obligationTypes={c.obligationTypes}
        reps={c.reps}
        mujtahids={c.mujtahids}
        wakalaTypes={c.wakalaTypes}
        distributions={c.distributions}
        messagingTarget={c.messagingTarget}
        voucherCollection={c.voucherCollection}
        onViewVoucher={c.setVoucherCollection}
        onCloseVoucher={() => c.setVoucherCollection(null)}
        onSaveCollection={c.handleSaveCollection}
        onChangeTypes={
          c.canEditSetup
            ? (next: any) => c.runSetupSave(() => c.replaceTypes.mutateAsync(next))
            : undefined
        }
        onChangeMujtahids={
          c.canEditSetup
            ? (next: any) => c.runSetupSave(() => c.replaceMujtahids.mutateAsync(next))
            : undefined
        }
        onChangeReps={
          c.canEditSetup
            ? (next: any) => c.runSetupSave(() => c.replaceReps.mutateAsync(next))
            : undefined
        }
        onChangeWakala={
          c.canEditSetup
            ? (next: any) => c.runSetupSave(() => c.replaceWakala.mutateAsync(next))
            : undefined
        }
        onRestore={c.handleRestore}
        onCloseForm={() => {
          c.setShowForm(false);
          c.setCopyCollectionDraft(null);
        }}
        onCloseDetail={() => c.setViewCollection(null)}
        onCloseComposer={c.closeComposer}
      />

      <ObligationsCsvImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        canWrite={c.canWrite}
      />
    </ModulePageShell>
  );
}
