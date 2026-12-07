import React, { useMemo } from "react";
import { Award, Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { FacultyDesignationDefinition } from "@mms/contracts";
import { EmptyCellDash } from "@mms/ui/app/EmptyCellDash";
import { EmptyState } from "@mms/ui";
import { StatusBadge, type StatusBadgeConfigItem } from "@mms/fe-core/components/StatusBadge";
import { ArchivedBadge } from "./ArchivedBadge";
import { SEMANTIC_BADGE } from "@mms/fe-core/ui/semanticTone";
import {
  DataTable,
  DataTableRowActions,
  type DataTableColumn,
  type DataTableFilter,
} from "@mms/fe-core/components/data-table";
import { useTranslation } from "@mms/fe-core/i18n";
import type { ModuleWorkToolbarProps } from "@mms/fe-core/components/moduleWorkToolbarTypes";

export interface FacultyDesignationsTableProps {
  designations: FacultyDesignationDefinition[];
  editingDesignationId?: string;
  isPending: boolean;
  isLoading?: boolean;
  canWrite?: boolean;
  onEdit: (designation: FacultyDesignationDefinition) => void;
  onDelete: (designation: FacultyDesignationDefinition) => void;
  onRestore?: (designation: FacultyDesignationDefinition) => void;
  /** Show Deleted toggle config (gold header control). */
  trashToggle?: ModuleWorkToolbarProps["trashToggle"];
}

/** Designations directory — Faculty Management model: department, name, parent, status. */
export function FacultyDesignationsTable({
  designations,
  editingDesignationId,
  isPending,
  isLoading = false,
  canWrite = true,
  onEdit,
  onDelete,
  onRestore,
  trashToggle,
}: FacultyDesignationsTableProps): React.JSX.Element {
  const { t } = useTranslation();
  const statusLabel = (d: FacultyDesignationDefinition) => t(`faculty.status.${d.status}`);
  const statusConfig: Record<string, StatusBadgeConfigItem> = {
    active: { label: t("faculty.status.active"), cls: SEMANTIC_BADGE.success },
    inactive: { label: t("faculty.status.inactive"), cls: SEMANTIC_BADGE.muted },
  };

  const columns: DataTableColumn<FacultyDesignationDefinition>[] = [
    {
      id: "name",
      kind: "title",
      label: t("faculty.designations.name"),
      fixed: true,
      render: (d) => (
        <span
          className="font-medium"
          style={{ paddingInlineStart: `${Math.max(0, (d.hierarchyRank ?? 1) - 1) * 0.75}rem` }}
        >
          {d.name}
        </span>
      ),
    },
    {
      id: "department",
      kind: "shortText",
      label: t("faculty.designations.department"),
      searchValue: (d) => d.departmentName ?? "",
      render: (d) => (
        <span className="text-xs text-muted-foreground">
          {d.departmentName ?? <EmptyCellDash />}
        </span>
      ),
    },
    {
      id: "parent",
      kind: "shortText",
      label: t("faculty.designations.parentDesignation"),
      searchValue: (d) => d.parentDesignationName ?? "",
      render: (d) => (
        <span className="text-xs text-muted-foreground">
          {d.parentDesignationName ?? <EmptyCellDash />}
        </span>
      ),
    },
    {
      id: "status",
      label: t("common.status"),
      width: 120,
      searchValue: (d) => (d.deletedAt ? t("faculty.detail.archivedSubtitle") : statusLabel(d)),
      render: (d) =>
        d.deletedAt ? (
          <ArchivedBadge />
        ) : (
          <StatusBadge status={d.status} config={statusConfig} size="sm" />
        ),
    },
  ];

  const departmentOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const d of designations)
      if (d.departmentId && !seen.has(d.departmentId))
        seen.set(d.departmentId, d.departmentName ?? d.departmentId);
    return [...seen]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [designations]);

  const filters: DataTableFilter<FacultyDesignationDefinition>[] = [
    {
      id: "department",
      label: t("faculty.designations.department"),
      options: departmentOptions,
      getValue: (d) => d.departmentId,
    },
    {
      id: "status",
      label: t("common.status"),
      options: [
        { value: "active", label: t("faculty.status.active") },
        { value: "inactive", label: t("faculty.status.inactive") },
      ],
      getValue: (d) => d.status,
    },
  ];

  return (
    <DataTable
      tableId="faculty.designations"
      label={t("faculty.tabs.designations")}
      data={designations}
      columns={columns}
      filters={filters}
      isLoading={isLoading}
      searchPlaceholder={t("faculty.designations.searchPlaceholder")}
      trashToggle={trashToggle}
      card={{
        title: (d) => d.name,
        badge: (d) =>
          d.deletedAt ? (
            <ArchivedBadge />
          ) : (
            <StatusBadge status={d.status} config={statusConfig} size="sm" />
          ),
      }}
      rowClassName={(d) =>
        d.id === editingDesignationId
          ? "bg-primary/10 ring-1 ring-inset ring-primary/40"
          : d.deletedAt
            ? "opacity-60 bg-muted/30"
            : d.status === "active"
              ? undefined
              : "opacity-70"
      }
      renderRowActions={
        canWrite
          ? (d) => {
              if (d.deletedAt) {
                return onRestore ? (
                  <DataTableRowActions
                    triggerLabel={t("common.actionsFor", { name: d.name })}
                    actions={[
                      {
                        id: "restore",
                        label: `${t("common.restore")} ${d.name}`,
                        icon: RotateCcw,
                        onClick: () => onRestore(d),
                        disabled: isPending,
                      },
                    ]}
                  />
                ) : undefined;
              }
              return (
                <DataTableRowActions
                  triggerLabel={t("common.actionsFor", { name: d.name })}
                  actions={[
                    {
                      id: "edit",
                      label: `${t("common.edit")} ${d.name}`,
                      icon: Pencil,
                      onClick: () => onEdit(d),
                      disabled: isPending,
                    },
                    {
                      id: "delete",
                      label: `${t("common.delete")} ${d.name}`,
                      icon: Trash2,
                      tone: "destructive",
                      onClick: () => onDelete(d),
                      disabled: isPending,
                    },
                  ]}
                />
              );
            }
          : undefined
      }
      emptyState={
        <EmptyState
          icon={Award}
          title={t("faculty.designations.emptyCatalog")}
          description={t("faculty.designations.setupHint")}
          compact
          variant="dashed"
        />
      }
    />
  );
}
