import React, { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Download, Plus, Presentation } from "lucide-react";
import {
  WORKSHOPS_MODULE_MANIFEST,
  workshopsTransferSchema,
  type WorkshopEvent,
  type WorkshopEventCreate,
  type WorkshopStatus,
} from "@mms/contracts";
import { ModulePageShell } from "@mms/fe-core/components/ModulePageShell";
import { ModuleTierMotion } from "@mms/ui/app/ModuleTierMotion";
import { ResponsiveAccordionTabs } from "@mms/fe-core/components/ResponsiveAccordionTabs";
import { Button } from "@mms/ui";
import { useDirectoryTrashState } from "@mms/fe-core/lib/useDirectoryTrashState";
import { useWorkSelection } from "@mms/fe-core/hooks/useWorkSelection";
import { useTranslation } from "@mms/fe-core/i18n";
import { useModuleShortcuts } from "@mms/fe-core/lib/useModuleShortcuts";
import { useDebounce } from "@mms/fe-core/hooks";
import { notify } from "@mms/fe-core/notify";
import { useModulePermissions } from "./host/usePermissions";
import { useGenericModuleExport } from "./host/useGenericModuleExport";
import {
  useCreateWorkshop,
  useDeleteWorkshop,
  useRestoreWorkshop,
  useTransitionWorkshop,
  useUpdateWorkshop,
  useWorkshopMetrics,
  useWorkshops,
} from "./host/workshopsCollection";
import { WORKSHOPS_SEARCH_INPUT_ID, WorkshopsWorkTab } from "./components/WorkshopsWorkTab";
import { WorkshopsReportsTab } from "./components/WorkshopsReportsTab";
import { WorkshopFormModal } from "./components/WorkshopFormModal";
import { WorkshopsSetupTab } from "./components/WorkshopsSetupTab";
import { useWorkshopPreferences } from "./hooks/useWorkshopsCompletionApi";

type Tier = (typeof WORKSHOPS_MODULE_MANIFEST.tiers)[number];

export default function WorkshopsPage(): React.JSX.Element {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<Tier>("work");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WorkshopEvent | null>(null);
  const [copyDraft, setCopyDraft] = useState<Partial<WorkshopEvent> | null>(null);
  const [formSession, setFormSession] = useState(0);
  const [search, setSearch] = useState("");
  const [viewingDeleted, setViewingDeleted] = useDirectoryTrashState();
  const { selectedIds, toggleSelected, toggleSelectAll, clearSelection } =
    useWorkSelection<string>();
  const { canRead, canWrite, canManage, canDelete, canViewSetup, canEditSetup } =
    useModulePermissions(WORKSHOPS_MODULE_MANIFEST);
  const { handleExport, isExporting } = useGenericModuleExport({
    path: "/api/workshops/export/csv",
    filename: "workshops.csv",
    auditPath: "/api/workshops/export-audit",
    columns: workshopsTransferSchema.exportColumns,
    canExport: canRead && !viewingDeleted,
  });
  // Setup defaults prefill a new workshop's completion criteria.
  const { data: preferences, isLoading: preferencesLoading } = useWorkshopPreferences({
    enabled: canWrite,
  });

  const debouncedSearch = useDebounce(search, 300);
  const list = useWorkshops({ includeDeleted: viewingDeleted, search: debouncedSearch });
  const { data: metrics, isError: metricsError } = useWorkshopMetrics({
    enabled: !viewingDeleted,
  });
  const metricValue = (value: number | undefined) => (metricsError ? "—" : (value ?? 0));
  const createWorkshop = useCreateWorkshop();
  const updateWorkshop = useUpdateWorkshop();
  const deleteWorkshop = useDeleteWorkshop();
  const restoreWorkshop = useRestoreWorkshop();
  const transitionWorkshop = useTransitionWorkshop();

  const openCreate = () => {
    // A create opened before the Setup defaults resolve would stay permanently
    // blank for the completion criteria; wait for the (page-scoped) query.
    if (!canWrite || viewingDeleted || preferencesLoading) return;
    setCopyDraft(null);
    setEditing(null);
    setFormSession((n) => n + 1);
    setFormOpen(true);
  };
  useModuleShortcuts({
    enabled: activeTab === "work",
    canWrite,
    showDeleted: viewingDeleted,
    onCreate: openCreate,
    searchInputId: WORKSHOPS_SEARCH_INPUT_ID,
    clearSelection,
  });

  const handleSave = async (input: WorkshopEventCreate) => {
    if (editing) await updateWorkshop.mutateAsync({ id: editing.id, body: input });
    else await createWorkshop.mutateAsync(input);
    notify.success(t("workshops.saved"));
  };

  const handleRestore = (id: string) => {
    restoreWorkshop.mutate(id, {
      onSuccess: () => notify.success(t("workshops.restored")),
      onError: (err: any) =>
        notify.error(err instanceof Error ? err.message : t("workshops.restoreFailed")),
    });
  };

  const handleTransition = async (
    workshop: WorkshopEvent,
    to: WorkshopStatus,
    reason?: string,
  ): Promise<boolean> => {
    if (!workshop.updatedAt) {
      notify.error(t("workshops.transitionFailed"));
      return false;
    }
    try {
      await transitionWorkshop.mutateAsync({
        id: workshop.id,
        to,
        ...(reason ? { reason } : {}),
        expectedUpdatedAt: workshop.updatedAt,
      });
      notify.success(t("workshops.transitioned"));
      return true;
    } catch (error) {
      notify.error(error instanceof Error ? error.message : t("workshops.transitionFailed"));
      return false;
    }
  };

  const handleDelete = (ids: string[]) => {
    for (const id of ids) {
      deleteWorkshop.mutate(id, {
        onSuccess: () =>
          notify.archivedWithUndo(t("common.recordArchived"), () => handleRestore(id)),
        onError: (err: any) =>
          notify.error(err instanceof Error ? err.message : t("workshops.deleteFailed")),
      });
    }
  };

  const tabs = [
    { id: "work" as const, label: t("nav.workshops") },
    ...(canRead ? [{ id: "reports" as const, label: t("module.reports") }] : []),
    ...(canViewSetup ? [{ id: "setup" as const, label: t("module.setup") }] : []),
  ];

  return (
    <ModulePageShell
      seoTitle={`MMS - ${t("nav.workshops")}`}
      seoDescription={t("page.workshops.subtitle")}
      headerIcon={Presentation}
      headerTitle={t("nav.workshops")}
      headerSubtitle={t("page.workshops.subtitle")}
      headerActions={
        <div className="flex items-center gap-2">
          {canRead && !viewingDeleted ? (
            <Button
              variant="ghost"
              icon={Download}
              onClick={() => void handleExport()}
              loading={isExporting}
              disabled={isExporting}
            >
              {t("common.export")}
            </Button>
          ) : null}
          {canWrite && !viewingDeleted ? (
            <Button
              variant="primary"
              icon={Plus}
              onClick={openCreate}
              disabled={preferencesLoading}
            >
              {t("workshops.create")}
            </Button>
          ) : null}
        </div>
      }
      metricsStrip={
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-muted-foreground">
          <span>
            {t("workshops.metrics.upcoming")}:{" "}
            <strong className="text-foreground">{metricValue(metrics?.upcoming)}</strong>
          </span>
          <span>
            {t("workshops.metrics.ongoing")}:{" "}
            <strong className="text-foreground">{metricValue(metrics?.ongoing)}</strong>
          </span>
          <span>
            {t("workshops.metrics.participants")}:{" "}
            <strong className="text-foreground">{metricValue(metrics?.participants)}</strong>
          </span>
        </div>
      }
    >
      <ResponsiveAccordionTabs
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab === "reports" || tab === "setup" ? tab : "work")}
        panelIdPrefix="workshops-tab"
      >
        <AnimatePresence mode="wait">
          <ModuleTierMotion tier={activeTab} className="space-y-4">
            {activeTab === "work" ? (
              <WorkshopsWorkTab
                workshops={list.data?.workshops ?? []}
                isLoading={list.isLoading}
                isError={list.isError}
                onRetry={() => void list.refetch()}
                search={search}
                onSearchChange={setSearch}
                canWrite={canWrite && !viewingDeleted}
                canManage={canManage}
                onTransition={handleTransition}
                canDelete={canDelete}
                viewingDeleted={viewingDeleted}
                selectedIds={selectedIds}
                onToggleSelected={toggleSelected}
                onToggleSelectAll={toggleSelectAll}
                onClearSelection={clearSelection}
                onToggleTrash={(next) => {
                  setViewingDeleted(next);
                  clearSelection();
                }}
                onEdit={(workshop) => {
                  setCopyDraft(null);
                  setEditing(workshop);
                  setFormSession((n) => n + 1);
                  setFormOpen(true);
                }}
                onCopy={(workshop) => {
                  setEditing(null);
                  setCopyDraft({
                    ...workshop,
                    id: undefined,
                    status: "draft",
                  });
                  setFormSession((n) => n + 1);
                  setFormOpen(true);
                }}
                onDelete={handleDelete}
                onRestore={handleRestore}
              />
            ) : null}
            {activeTab === "reports" && canRead ? <WorkshopsReportsTab /> : null}
            {activeTab === "setup" && canViewSetup ? (
              <WorkshopsSetupTab canEditSetup={canEditSetup} />
            ) : null}
          </ModuleTierMotion>
        </AnimatePresence>
      </ResponsiveAccordionTabs>

      <WorkshopFormModal
        key={formSession}
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setCopyDraft(null);
        }}
        initialData={editing}
        copyDraft={copyDraft}
        defaults={preferences ?? null}
        onSave={handleSave}
      />
    </ModulePageShell>
  );
}
