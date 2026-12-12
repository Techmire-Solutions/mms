import React from "react";
import { formatDate } from "@mms/contracts";
import { MODULE_ROW_ACTIONS_TRIGGER_CLASS } from "@mms/ui/app/ModuleRowActionsMenu";
import { StatusBadge } from "@mms/fe-core/components/StatusBadge";
import { useTranslation } from "@mms/fe-core/i18n";
import { ExaminationsRowActions } from "./ExaminationsRowActions";
import { WorkBatchTable, type WorkBatchTableColumn } from "@mms/fe-core/components/WorkBatchTable";
import type { Exam } from "@mms/contracts";
import {
  getExamMeta,
  type ExaminationsListContentProps,
} from "../lib/examinationsListContentShared";

export type ExaminationsListDesktopTableProps = ExaminationsListContentProps;

export function ExaminationsListDesktopTable(
  props: ExaminationsListDesktopTableProps,
): React.JSX.Element {
  const {
    exams,
    selectedIds,
    isColumnVisible,
    classes,
    enrollments,
    allVisibleSelected,
    someVisibleSelected,
    canWrite,
    canDelete,
    showDeleted,
    canTrashRows,
    statusConfig,
    getColumnWidth,
    onColumnResize,
    onEdit,
    onCopy,
    onToggleSelectAll,
    onToggleSelectedExam,
    onTrashAction,
  } = props;
  const { t } = useTranslation();
  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);

  const columns = React.useMemo<WorkBatchTableColumn<Exam>[]>(() => {
    const cols: WorkBatchTableColumn<Exam>[] = [];

    if (isColumnVisible("name")) {
      cols.push({
        id: "name",
        kind: "title",
        label: t("examinations.columns.exam.name"),
        noWrap: true,
        cellClassName: "font-semibold text-foreground",
        render: (exam: any) => exam.name,
      });
    }

    if (isColumnVisible("subject")) {
      cols.push({
        id: "subject",
        kind: "shortText",
        label: t("examinations.columns.exam.subject"),
        cellClassName: "text-muted-foreground",
        render: (exam: any) => exam.subject,
      });
    }

    if (isColumnVisible("date")) {
      cols.push({
        id: "date",
        kind: "date",
        label: t("examinations.columns.exam.date"),
        noWrap: true,
        cellClassName: "text-muted-foreground",
        render: (exam: any) => formatDate(exam.date, true),
      });
    }

    if (isColumnVisible("duration")) {
      cols.push({
        id: "duration",
        kind: "number",
        label: t("examinations.columns.exam.duration"),
        noWrap: true,
        cellClassName: "text-muted-foreground",
        render: (exam: any) => t("examinations.durationMinutes", { minutes: exam.duration }),
      });
    }

    if (isColumnVisible("status")) {
      cols.push({
        id: "status",
        kind: "status",
        label: t("examinations.columns.exam.status"),
        noWrap: true,
        render: (exam: any) => <StatusBadge status={exam.status} config={statusConfig} size="sm" />,
      });
    }

    if (isColumnVisible("totalMarks")) {
      cols.push({
        id: "totalMarks",
        kind: "number",
        label: t("examinations.columns.exam.totalMarks"),
        noWrap: true,
        cellClassName: "font-bold text-foreground",
        render: (exam: any) => exam.totalMarks,
      });
    }

    if (isColumnVisible("passingMarks")) {
      cols.push({
        id: "passingMarks",
        kind: "number",
        label: t("examinations.columns.exam.passingMarks"),
        noWrap: true,
        cellClassName: "text-foreground",
        render: (exam: any) => exam.passingMarks,
      });
    }

    if (isColumnVisible("classes")) {
      cols.push({
        id: "classes",
        kind: "chips",
        label: t("examinations.columns.exam.classes"),
        truncate: true,
        cellClassName: "text-xs text-muted-foreground max-w-cell-sm",
        render: (exam: any) => {
          const { assignedClasses } = getExamMeta(exam, classes, enrollments);
          return assignedClasses.map((sessionClass: any) => sessionClass.name).join(", ") || "—";
        },
      });
    }

    if (isColumnVisible("description")) {
      cols.push({
        id: "description",
        kind: "longText",
        label: t("examinations.columns.exam.description"),
        truncate: true,
        cellClassName: "text-xs text-muted-foreground max-w-cell-sm",
        render: (exam: any) => exam.description?.trim() || "—",
      });
    }

    return cols;
  }, [classes, enrollments, isColumnVisible, statusConfig, t]);

  return (
    <WorkBatchTable
      data={exams}
      columns={columns}
      caption={t("examinations.exams")}
      tableBodyClassName="divide-y divide-border/50"
      onRowClick={props.onRowClick ? (exam: any) => props.onRowClick?.(exam.id) : undefined}
      selection={
        canDelete
          ? {
              selectedIds,
              onSelectOne: (id: any) =>
                onToggleSelectedExam(String(id), !selectedSet.has(String(id))),
              onSelectAll: () => onToggleSelectAll(!allVisibleSelected),
              allSelected: allVisibleSelected,
              someSelected: someVisibleSelected,
              selectAllAriaLabel: t("examinations.trash.selectAll"),
              selectRowAriaLabel: (exam: any) =>
                t("examinations.trash.selectExam", { name: exam.name }),
            }
          : undefined
      }
      columnResize={{
        getColumnWidth: (key: any) => getColumnWidth?.(key),
        onColumnResize,
      }}
      renderRowActions={(exam: any) => (
        <ExaminationsRowActions
          exam={exam}
          canWrite={canWrite}
          canDelete={canTrashRows}
          showDeleted={showDeleted}
          triggerClassName={MODULE_ROW_ACTIONS_TRIGGER_CLASS}
          onEdit={onEdit}
          onCopy={onCopy}
          onTrashAction={onTrashAction}
        />
      )}
    />
  );
}
