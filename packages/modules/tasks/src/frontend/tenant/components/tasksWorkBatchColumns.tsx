/**
 * @file tasksWorkBatchColumns.tsx
 * @description WorkBatchTable column definitions for Tasks Work directory.
 */

import { User as UserIcon } from "lucide-react";
import {
  formatDate,
  type TaskRecord,
  type TaskStatus,
  type AppTranslationKey,
} from "@mms/contracts";
import type { WorkBatchTableColumn } from "@mms/fe-core/components/WorkBatchTable";
import { TableCellLink } from "@mms/ui";
import { TaskPriorityBadge } from "./TaskBadges";
import { TaskStatusMenu } from "./TaskStatusMenu";

export function buildTasksWorkBatchColumns(
  t: (key: AppTranslationKey) => string,
  canWrite: boolean,
  onChangeStatus: (task: TaskRecord, status: TaskStatus) => void,
  onView: (task: TaskRecord) => void,
  statusPending?: boolean,
  options?: {
    isColumnVisible?: (key: string) => boolean;
    getColumnWidth?: (key: string) => number | undefined;
  },
): WorkBatchTableColumn<TaskRecord>[] {
  const isVisible = options?.isColumnVisible ?? (() => true);
  const widthOf = options?.getColumnWidth;

  const columns: WorkBatchTableColumn<TaskRecord>[] = [
    {
      id: "title",
      label: t("tasks.title"),
      width: widthOf?.("title"),
      render: (task) => (
        <TableCellLink
          tap
          className="w-full min-w-0 max-w-full justify-start text-start font-medium"
          onClick={() => onView(task)}
          title={task.title}
        >
          <span className="truncate">{task.title}</span>
        </TableCellLink>
      ),
    },
    {
      id: "description",
      label: t("tasks.description"),
      width: widthOf?.("description") ?? 220,
      render: (task) =>
        task.description ? (
          <div className="text-xs text-muted-foreground line-clamp-2">{task.description}</div>
        ) : (
          <span className="text-muted-foreground text-xs">—</span>
        ),
    },
    {
      id: "priority",
      label: t("tasks.priority"),
      width: widthOf?.("priority") ?? 120,
      noWrap: true,
      render: (task) => <TaskPriorityBadge priority={task.priority} />,
    },
    {
      id: "status",
      label: t("tasks.status"),
      width: widthOf?.("status") ?? 140,
      noWrap: true,
      render: (task) => (
        <TaskStatusMenu
          task={task}
          canChange={canWrite}
          pending={statusPending}
          onChangeStatus={onChangeStatus}
        />
      ),
    },
    {
      id: "assignees",
      label: t("tasks.assignees"),
      width: widthOf?.("assignees"),
      truncate: true,
      render: (task) =>
        task.assignees?.length ? (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <UserIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {task.assignees.map((a) => a.facultyName || t("tasks.assigneeFallback")).join(", ")}
            </span>
          </div>
        ) : (
          <span className="text-muted-foreground text-xs">{t("tasks.noAssignees")}</span>
        ),
    },
    {
      id: "dueAt",
      label: t("tasks.dueAt"),
      width: widthOf?.("dueAt") ?? 120,
      noWrap: true,
      render: (task) => {
        if (!task.dueAt) return <span className="text-muted-foreground text-xs">—</span>;
        const isOverdue =
          task.status !== "completed" &&
          task.status !== "cancelled" &&
          new Date(task.dueAt) < new Date();
        return (
          <span
            className={
              isOverdue ? "text-destructive font-medium text-xs" : "text-muted-foreground text-xs"
            }
          >
            {formatDate(task.dueAt)}
          </span>
        );
      },
    },
  ];

  return columns.filter((column) => column.id === "title" || isVisible(column.id));
}
