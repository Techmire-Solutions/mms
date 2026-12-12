/**
 * @file WorkshopsDirectory.tsx
 * @description Table / cards directory for the Workshops Work tier.
 */

import React, { useMemo } from "react";
import { CalendarDays, Copy, Pencil, RotateCcw, Trash2, Users } from "lucide-react";
import type { WorkshopEvent, WorkshopStatus } from "@mms/contracts";
import { WorkBatchTable } from "@mms/fe-core/components/WorkBatchTable";
import { DataTableRowActions } from "@mms/fe-core/components/data-table";
import { ModuleTableFooterCount } from "@mms/ui/app/ModuleTableFooterCount";
import { Button, EmptyState } from "@mms/ui";
import { ModuleDirectoryCards } from "@mms/fe-core/components/ModuleDirectoryCards";
import { useCurrency } from "../host/useCurrency";
import { useTranslation } from "@mms/fe-core/i18n";
import type { WorkDirectoryViewMode } from "@mms/fe-core/tenant";
import { formatDirectoryPageCountLabel } from "@mms/fe-core/tenant/formatDirectoryPageCountLabel";
import { getDirectoryPageSelection } from "@mms/fe-core/lib/directorySelection";
import { Checkbox } from "@mms/ui";
import {
  buildWorkshopsWorkColumns,
  formatWorkshopDates,
  formatWorkshopFill,
} from "./workshopsWorkColumns";

export interface WorkshopsDirectoryProps {
  viewMode: WorkDirectoryViewMode;
  workshops: WorkshopEvent[];
  selectedIds: string[];
  viewingDeleted: boolean;
  canWrite: boolean;
  canDelete: boolean;
  isLoading: boolean;
  isColumnVisible: (key: string) => boolean;
  getColumnWidth: (key: string) => number | undefined;
  onColumnResize: (key: string, width: number) => void;
  onToggleSelected: (id: string, checked: boolean) => void;
  onToggleSelectAll: (checked: boolean, visibleIds: string[]) => void;
  onView: (workshop: WorkshopEvent) => void;
  onEdit: (workshop: WorkshopEvent) => void;
  onCopy?: (workshop: WorkshopEvent) => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onTransition: (workshop: WorkshopEvent, to: WorkshopStatus, reason?: string) => Promise<boolean>;
}

export function WorkshopsDirectory({
  viewMode,
  workshops,
  selectedIds,
  viewingDeleted,
  canWrite,
  canDelete,
  isLoading,
  isColumnVisible,
  getColumnWidth,
  onColumnResize,
  onToggleSelected,
  onToggleSelectAll,
  onView,
  onEdit,
  onCopy,
  onDelete,
  onRestore,
  onTransition: _onTransition,
}: WorkshopsDirectoryProps): React.JSX.Element {
  const { t } = useTranslation();
  const { formatCurrency } = useCurrency();
  const pageIds = useMemo(() => workshops.map((workshop) => workshop.id), [workshops]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const { allSelected, someSelected } = getDirectoryPageSelection(pageIds, selectedIds);
  const columns = useMemo(
    () => buildWorkshopsWorkColumns(t, formatCurrency, onView, { isColumnVisible, getColumnWidth }),
    [t, formatCurrency, onView, isColumnVisible, getColumnWidth],
  );
  const pageCountLabel = formatDirectoryPageCountLabel(workshops.length, t, {
    singular: "workshops.singular",
    plural: "nav.workshops",
  });
  const selectedCountLabel = t("workshops.selectedCount", { count: selectedIds.length });

  const rowActions = (workshop: WorkshopEvent) => {
    if (viewingDeleted) {
      return canDelete
        ? [
            {
              id: "restore",
              label: t("workshops.restore"),
              icon: RotateCcw,
              onClick: () => onRestore(workshop.id),
            },
          ]
        : [];
    }
    return [
      ...(canWrite
        ? [
            { id: "edit", label: t("common.edit"), icon: Pencil, onClick: () => onEdit(workshop) },
            ...(onCopy
              ? [
                  {
                    id: "copy",
                    label: t("common.copy"),
                    icon: Copy,
                    onClick: () => onCopy(workshop),
                  },
                ]
              : []),
          ]
        : []),
      ...(canDelete
        ? [
            {
              id: "delete",
              label: t("common.delete"),
              icon: Trash2,
              tone: "destructive" as const,
              onClick: () => onDelete(workshop.id),
            },
          ]
        : []),
    ];
  };

  const empty = (
    <EmptyState
      title={viewingDeleted ? t("workshops.trashEmptyTitle") : t("workshops.emptyTitle")}
      description={
        viewingDeleted ? t("workshops.trashEmptyDescription") : t("workshops.emptyDescription")
      }
    />
  );

  if (viewMode === "cards") {
    if (!isLoading && workshops.length === 0) return empty;
    return (
      <div aria-busy={isLoading || undefined}>
        <ModuleDirectoryCards
          items={workshops}
          selectedIds={selectedIds}
          onSelectAll={canDelete ? () => onToggleSelectAll(!allSelected, pageIds) : undefined}
          allSelected={allSelected}
          someSelected={someSelected}
          selectAllLabel={t("common.selectAll")}
          deselectAllLabel={t("common.deselect")}
          selectedCountLabel={selectedCountLabel}
          pageCountLabel={pageCountLabel}
          checkboxIdPrefix="workshops-select-cards"
          renderItem={(workshop) => {
            const actions = rowActions(workshop);
            return (
              <article
                key={workshop.id}
                className="rounded-lg border border-border bg-card p-4 text-start shadow-xs"
              >
                <div className="flex items-start gap-3">
                  {canDelete ? (
                    <Checkbox
                      id={`workshops-select-cards-${workshop.id}`}
                      aria-label={workshop.title}
                      checked={selectedSet.has(workshop.id)}
                      onCheckedChange={(checked) => onToggleSelected(workshop.id, checked)}
                      className="mt-1"
                    />
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onView(workshop)}
                    className="h-auto min-h-11 flex-1 justify-start whitespace-normal rounded-sm px-0 text-start font-medium text-foreground hover:bg-transparent hover:underline active:bg-transparent"
                  >
                    {workshop.title}
                  </Button>
                  {actions.length > 0 ? (
                    <DataTableRowActions
                      triggerLabel={t("common.actionsFor", { name: workshop.title })}
                      triggerVariant="card"
                      actions={actions}
                    />
                  ) : null}
                </div>
                <dl className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
                    <dt className="sr-only">{t("workshops.dates")}</dt>
                    <dd>{formatWorkshopDates(workshop)}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="size-4 shrink-0" aria-hidden="true" />
                    <dt className="sr-only">{t("workshops.participants")}</dt>
                    <dd className="tabular-nums">{formatWorkshopFill(t, workshop)}</dd>
                  </div>
                </dl>
              </article>
            );
          }}
        />
      </div>
    );
  }

  return (
    <>
      <WorkBatchTable
        data={workshops}
        columns={columns}
        isLoading={isLoading}
        stickyColumnId="title"
        columnResize={{ getColumnWidth, onColumnResize }}
        selection={
          canDelete
            ? {
                selectedIds: selectedSet,
                onSelectOne: (id) => onToggleSelected(id, !selectedSet.has(id)),
                onSelectAll: () => onToggleSelectAll(!allSelected, pageIds),
                allSelected,
                someSelected,
                selectAllAriaLabel: allSelected ? t("common.deselect") : t("common.selectAll"),
                selectRowAriaLabel: (workshop) => workshop.title,
              }
            : undefined
        }
        onRowClick={onView}
        renderRowActions={(workshop) => {
          const actions = rowActions(workshop);
          return actions.length > 0 ? (
            <DataTableRowActions
              triggerLabel={t("common.actionsFor", { name: workshop.title })}
              actions={actions}
            />
          ) : null;
        }}
        emptyState={empty}
      />
      <ModuleTableFooterCount
        selectedCount={selectedIds.length}
        selectedCountLabel={selectedCountLabel}
        pageCountLabel={pageCountLabel}
      />
    </>
  );
}
