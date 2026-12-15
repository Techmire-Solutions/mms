/**
 * @file tasksExportService.ts
 * @description CSV export for the Tasks module (streamed + buffered).
 *
 * The Work directory paginates with OFFSET; this exporter walks every page so a
 * tasks export is complete rather than silently truncated to the first page.
 */
import {
  buildCsvContent,
  buildTenantExportFilename,
  ensureAppLanguagePack,
  localizeTransferColumns,
  resolveTransferColumns,
  tasksTransferSchema,
  type TaskListQuery,
  type TaskRecord,
  type TaskPriority,
  type TaskStatus,
  type TaskTransferEntity,
} from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import { listTasks } from "../use-cases/tasksUseCases.js";
import { getWorkspaceTimezone } from "./taskSettingsService.js";
import { formatIsoDateInTimezone } from "@mms/be-core/datetime/workspaceDayBounds";

export interface TasksExportOptions {
  columns?: unknown;
  filename?: string;
  language?: string;
  allowDeleted?: boolean;
}

export interface TasksCsvExportResult {
  csv: string;
  filename: string;
  count: number;
}

const PAGE_SIZE = 250;

function requestedColumnIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids = value.flatMap((entry) => {
    if (typeof entry === "string") return [entry];
    if (entry && typeof entry === "object" && "id" in entry) {
      const id = (entry as { id?: unknown }).id;
      return typeof id === "string" ? [id] : [];
    }
    return [];
  });
  return ids.length > 0 ? ids : undefined;
}

function resolveTasksExportColumns(options: TasksExportOptions) {
  return localizeTransferColumns(
    resolveTransferColumns(tasksTransferSchema.exportColumns, requestedColumnIds(options.columns)),
    options.language ?? "en",
  );
}

function requireTenant(): string {
  const tenant = getRequestTenant()?.trim().toLowerCase();
  if (!tenant) throw new Error("Tenant context required for tasks export");
  return tenant;
}

function resolveFilename(tenant: string, raw: string | undefined): string {
  const base = raw?.trim() || "tasks.csv";
  const withExt = base.toLowerCase().endsWith(".csv") ? base : `${base}.csv`;
  return buildTenantExportFilename(tenant, withExt);
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readBool(value: unknown): boolean {
  return value === true || value === "true";
}

function readIds(value: unknown): string | undefined {
  const list = Array.isArray(value)
    ? value.map((entry) => String(entry).trim()).filter(Boolean)
    : (readString(value) ?? "").split(",");
  const ids = list
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 500);
  return ids.length > 0 ? ids.join(",") : undefined;
}

function toListQuery(query: Record<string, unknown>, allowDeleted: boolean): TaskListQuery {
  return {
    status: readString(query.status) as TaskStatus | undefined,
    priority: readString(query.priority) as TaskPriority | undefined,
    assignedToFacultyId: readString(query.assignedToFacultyId),
    assignedToUserId: readString(query.assignedToUserId),
    createdById: readString(query.createdById),
    search: readString(query.search),
    dueFrom: readString(query.dueFrom),
    dueTo: readString(query.dueTo),
    statuses: readString(query.statuses),
    priorities: readString(query.priorities),
    overdue: readBool(query.overdue),
    dueOn: readString(query.dueOn),
    ids: readIds(query.ids) ?? readIds(query.includeIds),
    includeDeleted: allowDeleted && readBool(query.includeDeleted),
    limit: PAGE_SIZE,
    offset: 0,
  };
}

async function loadExportPage(
  tenant: string,
  query: TaskListQuery,
  page: number,
): Promise<{ rows: TaskRecord[]; hasMore: boolean }> {
  const offset = (page - 1) * PAGE_SIZE;
  const result = await listTasks(tenant, { ...query, offset });
  return { rows: result.tasks, hasMore: offset + result.tasks.length < result.total };
}

function taskToTransferEntity(task: TaskRecord, timezone: string): TaskTransferEntity {
  const assignees = (task.assignees ?? [])
    .map((assignee) => assignee.facultyName ?? assignee.userEmail ?? assignee.userId)
    .filter(Boolean)
    .join("; ");
  return {
    title: task.title,
    assignee: assignees,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueAt ? formatIsoDateInTimezone(String(task.dueAt), timezone) : "",
    description: task.description ?? "",
    notes: "",
  };
}

/** Buffered CSV export (worker fallback when streaming is unavailable). */
export async function buildTasksCsvExport(
  query: Record<string, unknown>,
  options: TasksExportOptions,
): Promise<TasksCsvExportResult> {
  const tenant = requireTenant();
  const filename = resolveFilename(tenant, options.filename);
  const listQuery = toListQuery(query, options.allowDeleted === true);
  const timezone = await getWorkspaceTimezone(tenant);
  await ensureAppLanguagePack(options.language ?? "en");
  const columns = resolveTasksExportColumns(options);

  const transferRows: TaskTransferEntity[] = [];
  let count = 0;
  for (let page = 1; ; page += 1) {
    const result = await loadExportPage(tenant, listQuery, page);
    transferRows.push(...result.rows.map((task) => taskToTransferEntity(task, timezone)));
    count += result.rows.length;
    if (!result.hasMore) break;
  }

  return {
    csv: buildCsvContent(tasksTransferSchema.buildGrid(transferRows, columns)),
    filename,
    count,
  };
}

/** Streaming CSV export used by the queued job (constant memory per chunk). */
export async function* generateTasksCsvStreamChunks(
  query: Record<string, unknown>,
  options: TasksExportOptions,
): AsyncGenerator<string, { count: number; filename: string }, undefined> {
  const tenant = requireTenant();
  const filename = resolveFilename(tenant, options.filename);
  const listQuery = toListQuery(query, options.allowDeleted === true);
  const timezone = await getWorkspaceTimezone(tenant);
  await ensureAppLanguagePack(options.language ?? "en");
  const columns = resolveTasksExportColumns(options);

  yield buildCsvContent([columns.map((column) => column.label)]);
  let count = 0;
  for (let page = 1; ; page += 1) {
    const result = await loadExportPage(tenant, listQuery, page);
    if (result.rows.length > 0) {
      const mapped = result.rows.map((task) => taskToTransferEntity(task, timezone));
      const dataRows = tasksTransferSchema.buildGrid(mapped, columns).slice(1);
      yield "\n" + buildCsvContent(dataRows);
      count += result.rows.length;
    }
    if (!result.hasMore) break;
  }
  return { count, filename };
}
