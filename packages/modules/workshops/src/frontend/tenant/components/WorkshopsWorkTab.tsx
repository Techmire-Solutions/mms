/**
 * @file WorkshopsWorkTab.tsx
 * @description Workshops Work tier — toolbar, bulk chrome, directory and detail drawer.
 */

import React, { useState } from "react";
import { Presentation } from "lucide-react";
import { WORKSHOPS_MODULE_MANIFEST, type WorkshopEvent, type WorkshopStatus } from "@mms/contracts";
import { ModuleWorkToolbar } from "@mms/fe-core/components/ModuleWorkToolbar";
import { BulkSelectionBar } from "@mms/fe-core/components/BulkSelectionBar";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { useWorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { useTranslation } from "@mms/fe-core/i18n";
import { useWorkshopsColumnLayout } from "../hooks/useWorkshopsColumnLayout";
import { WorkshopsDirectory } from "./WorkshopsDirectory";
import { WorkshopDetailDrawer } from "./WorkshopDetailDrawer";

/** Focus target for the module search shortcut (`/` or Cmd/Ctrl+K). */
export const WORKSHOPS_SEARCH_INPUT_ID = "workshops-search-input";

export interface WorkshopsWorkTabProps {
  workshops: WorkshopEvent[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  search: string;
  onSearchChange: (value: string) => void;
  canWrite: boolean;
  canManage: boolean;
  canDelete: boolean;
  viewingDeleted: boolean;
  selectedIds: string[];
  onToggleSelected: (id: string, checked: boolean) => void;
  onToggleSelectAll: (checked: boolean, visibleIds: string[]) => void;
  onClearSelection: () => void;
  onToggleTrash: (next: boolean) => void;
  onEdit: (workshop: WorkshopEvent) => void;
  onCopy?: (workshop: WorkshopEvent) => void;
  onDelete: (ids: string[]) => void;
  onRestore: (id: string) => void;
  /** Publish / unpublish / complete / cancel; resolves true when the transition committed. */
  onTransition: (workshop: WorkshopEvent, to: WorkshopStatus, reason?: string) => Promise<boolean>;
}

export function WorkshopsWorkTab({
  workshops,
  isLoading,
  isError,
  onRetry,
  search,
  onSearchChange,
  canWrite,
  canManage,
  canDelete,
  viewingDeleted,
  selectedIds,
  onToggleSelected,
  onToggleSelectAll,
  onClearSelection,
  onToggleTrash,
  onEdit,
  onCopy,
  onDelete,
  onRestore,
  onTransition,
}: WorkshopsWorkTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const [viewing, setViewing] = useState<WorkshopEvent | null>(null);
  const { viewMode, setViewMode } = useWorkDirectoryViewMode();
  const {
    columnRegistry,
    isColumnVisible,
    getColumnWidth,
    setColumnWidth,
    updateUserColumnLayout,
    resetColumnLayout,
    customizerLabels,
  } = useWorkshopsColumnLayout();

  return (
    <div className="space-y-3">
      <ModuleWorkToolbar
        regionLabel={t("nav.workshops")}
        shownCountLabel={t("workshops.shownCount", { count: workshops.length })}
        search={search}
        onSearchChange={onSearchChange}
        searchId={WORKSHOPS_SEARCH_INPUT_ID}
        searchPlaceholder={t("workshops.searchPlaceholder")}
        trashToggle={
          canDelete
            ? {
                canViewDeleted: canDelete,
                viewingDeleted,
                onToggle: onToggleTrash,
                activeLabel: t("workshops.showActive"),
                deletedLabel: t("workshops.showDeleted"),
              }
            : undefined
        }
        viewModeToggle={{ viewMode, onViewModeChange: setViewMode }}
        columnCustomizer={{
          registry: columnRegistry,
          onUpdate: updateUserColumnLayout,
          onReset: resetColumnLayout,
          labels: customizerLabels,
        }}
      />

      <BulkSelectionBar
        selectedCount={selectedIds.length}
        viewingDeleted={viewingDeleted}
        canDelete={canDelete}
        onRequestBulkDelete={() => {
          onDelete(selectedIds);
          onClearSelection();
        }}
        onRequestBulkRestore={() => {
          for (const id of selectedIds) onRestore(id);
          onClearSelection();
        }}
        onClearSelection={onClearSelection}
        bulkActions={WORKSHOPS_MODULE_MANIFEST.work.bulkActions}
        leadingIcon={Presentation}
        i18nNamespace="workshops"
      />

      {isError ? (
        <ErrorState
          title={t("workshops.loadFailed")}
          description={t("workshops.loadFailedHint")}
          onRetry={onRetry}
        />
      ) : (
        <WorkshopsDirectory
          viewMode={viewMode}
          workshops={workshops}
          selectedIds={selectedIds}
          viewingDeleted={viewingDeleted}
          canWrite={canWrite}
          canDelete={canDelete}
          isLoading={isLoading}
          isColumnVisible={isColumnVisible}
          getColumnWidth={getColumnWidth}
          onColumnResize={setColumnWidth}
          onToggleSelected={onToggleSelected}
          onToggleSelectAll={onToggleSelectAll}
          onView={setViewing}
          onEdit={onEdit}
          onCopy={onCopy}
          onDelete={(id) => onDelete([id])}
          onRestore={onRestore}
          onTransition={onTransition}
        />
      )}

      <WorkshopDetailDrawer
        key={viewing?.id ?? "no-workshop"}
        workshop={viewing}
        canWrite={canWrite && !viewingDeleted}
        canManage={canManage && !viewingDeleted}
        canDelete={canDelete}
        onClose={() => setViewing(null)}
        onEdit={(workshop) => {
          setViewing(null);
          onEdit(workshop);
        }}
        onRestore={onRestore}
        onTransition={onTransition}
      />
    </div>
  );
}
