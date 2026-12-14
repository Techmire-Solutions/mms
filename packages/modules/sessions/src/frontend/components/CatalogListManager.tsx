import React, { useState } from "react";
import { ListChecks, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { AcademicCatalogItem, AcademicCatalogKind } from "@mms/contracts";
import {
  DataTable,
  DataTableRowActions,
  type DataTableColumn,
} from "@mms/fe-core/components/data-table";
import { Button } from "@mms/ui";
import { ConfirmAlertDialog } from "@mms/fe-core/components/ConfirmAlertDialog";
import { EmptyState } from "@mms/ui";
import { ErrorState } from "@mms/fe-core/components/ErrorState";
import { StatusBadge, type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { SEMANTIC_BADGE } from "@mms/fe-core/ui/semanticTone";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  useAcademicCatalogActions,
  useAcademicCatalogItems,
} from "../tenant/host/useAcademicCatalog.js";
import { CatalogItemFormModal } from "./CatalogItemFormModal.js";

export interface CatalogListManagerProps {
  kind: AcademicCatalogKind;
  canWrite: boolean;
  /** Trash view (show deleted + restore) needs delete permission. */
  canDelete?: boolean;
}

/** Setup directory for one academic catalog: list, add/edit, archive, delete, restore. */
export function CatalogListManager({
  kind,
  canWrite,
  canDelete = false,
}: CatalogListManagerProps): React.JSX.Element {
  const { t } = useTranslation();
  const [showDeleted, setShowDeleted] = useState(false);
  const [editing, setEditing] = useState<AcademicCatalogItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [toDelete, setToDelete] = useState<AcademicCatalogItem | null>(null);
  const query = useAcademicCatalogItems(kind, { includeDeleted: canDelete && showDeleted });
  const actions = useAcademicCatalogActions(kind);
  const rows = query.data ?? [];
  const item = t(`academicCatalog.kind.${kind}.singular`);
  const items = t(`academicCatalog.kind.${kind}.title`);

  const statusConfig: Record<string, StatusBadgeConfigItem> = {
    active: { label: t("academicCatalog.status.active"), cls: SEMANTIC_BADGE.success },
    archived: { label: t("academicCatalog.status.archived"), cls: SEMANTIC_BADGE.muted },
    deleted: { label: t("academicCatalog.deleted"), cls: SEMANTIC_BADGE.destructive },
  };
  const statusOf = (row: AcademicCatalogItem) => (row.deletedAt ? "deleted" : row.status);
  const badge = (row: AcademicCatalogItem) => (
    <StatusBadge status={statusOf(row)} config={statusConfig} size="sm" />
  );

  const columns: DataTableColumn<AcademicCatalogItem>[] = [
    {
      id: "name",
      kind: "title",
      label: t("academicCatalog.name"),
      fixed: true,
      render: (row: any) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium" title={row.name}>
            {row.name}
          </span>
          {row.isSystem ? (
            <span className="text-xs text-muted-foreground">{t("academicCatalog.system")}</span>
          ) : null}
        </span>
      ),
    },
    {
      id: "shortName",
      label: t("academicCatalog.shortName"),
      width: 140,
      render: (row: any) => row.shortName ?? "—",
    },
    {
      id: "code",
      label: t("academicCatalog.code"),
      width: 160,
      defaultHidden: true,
      render: (row: any) => row.code ?? "—",
    },
    {
      id: "status",
      label: t("common.status"),
      width: 130,
      searchValue: (row: any) => statusConfig[statusOf(row)].label,
      render: badge,
    },
  ];

  const openEditor = (row: AcademicCatalogItem | null) => {
    setEditing(row);
    setModalOpen(true);
  };

  if (query.isError) {
    return (
      <ErrorState
        title={t("academicCatalog.loadFailed", { items })}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t(`academicCatalog.kind.${kind}.hint`)}</p>
        {canWrite ? (
          <Button type="button" size="sm" onClick={() => openEditor(null)} className="min-h-11">
            <Plus className="size-4" aria-hidden />
            {t("academicCatalog.add", { item })}
          </Button>
        ) : null}
      </div>
      <DataTable
        tableId={`sessions.setup.${kind}`}
        label={items}
        data={rows}
        columns={columns}
        isLoading={query.isLoading}
        searchPlaceholder={t("academicCatalog.search", { items })}
        card={{ title: (row: any) => row.name, badge }}
        rowClassName={(row: any) =>
          row.status === "active" && !row.deletedAt ? undefined : "opacity-70"
        }
        trashToggle={
          canDelete
            ? {
                canViewDeleted: true,
                viewingDeleted: showDeleted,
                onToggle: (viewing) => setShowDeleted(viewing),
                activeLabel: t("academicCatalog.status.active"),
                deletedLabel: t("academicCatalog.showDeleted"),
              }
            : undefined
        }
        renderRowActions={
          canWrite
            ? (row: any) => (
                <DataTableRowActions
                  triggerLabel={t("common.actionsFor", { name: row.name })}
                  actions={
                    row.deletedAt
                      ? [
                          {
                            id: "restore",
                            label: `${t("academicCatalog.restore")} ${row.name}`,
                            icon: RotateCcw,
                            onClick: () => void actions.restore(row),
                            disabled: actions.isPending,
                          },
                        ]
                      : [
                          {
                            id: "edit",
                            label: `${t("common.edit")} ${row.name}`,
                            icon: Pencil,
                            onClick: () => openEditor(row),
                            disabled: actions.isPending,
                          },
                          ...(row.isSystem
                            ? []
                            : [
                                {
                                  id: "delete",
                                  label: `${t("common.delete")} ${row.name}`,
                                  icon: Trash2,
                                  tone: "destructive" as const,
                                  onClick: () => setToDelete(row),
                                  disabled: actions.isPending,
                                },
                              ]),
                        ]
                  }
                />
              )
            : undefined
        }
        emptyState={
          <EmptyState
            icon={ListChecks}
            title={t(showDeleted ? "academicCatalog.emptyDeleted" : "academicCatalog.empty", {
              items,
            })}
            compact
            variant="dashed"
            action={
              canWrite && !showDeleted ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openEditor(null)}
                  className="min-h-11"
                >
                  <Plus className="size-4" aria-hidden />
                  {t("academicCatalog.add", { item })}
                </Button>
              ) : null
            }
          />
        }
      />

      {canWrite ? (
        <CatalogItemFormModal
          open={modalOpen}
          kind={kind}
          entry={editing}
          existing={rows}
          isPending={actions.isPending}
          onClose={() => setModalOpen(false)}
          onSave={async (body: any) => (await actions.save(editing?.id, body)) !== null}
        />
      ) : null}

      <ConfirmAlertDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("academicCatalog.deleteTitle", { item })}
        description={toDelete ? t("academicCatalog.deleteConfirm", { name: toDelete.name }) : ""}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        destructive
        onConfirm={async () => {
          if (toDelete) await actions.remove(toDelete);
          setToDelete(null);
        }}
      />
    </div>
  );
}
