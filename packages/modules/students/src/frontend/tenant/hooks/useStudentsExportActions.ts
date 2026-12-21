import {
  DEFAULT_STUDENT_EXPORT_COLUMNS,
  mergeCustomStudentExportColumns,
  studentColumnLabelKey,
  studentsTransferSchema,
  INITIAL_STUDENT_FIELD_SEED,
  type AppTranslationKey,
  type StudentExportColumn,
  type StudentsListQuery,
  type StudentsSettings,
  type StudentsQuickFilter,
} from "@mms/contracts";
import { startServerStudentsCsvExport } from "../lib/startServerStudentsCsvExport";
import { useModuleServerCsvExportActions } from "@mms/fe-core/lib/useModuleServerCsvExportActions";
import type { StudentsListContentSortField } from "../lib/studentsListTypes";
import { useStudentsCrudNotify } from "./useStudentsCrudNotify";

interface UseStudentsExportActionsOptions {
  tableColumns: StudentExportColumn[];
  canExport: boolean;
  /** Debounced directory search — the same value the visible list was filtered by. */
  search: string;
  filterStatus: string[];
  filterGender: string;
  quickFilter: StudentsQuickFilter;
  sortField: StudentsListContentSortField | null;
  sortDir: "asc" | "desc";
  viewingDeleted: boolean;
  /** Whether any directory filter is applied — selects the audit scope. */
  hasActiveFilters: boolean;
  selectedIds: string[];
}

/**
 * Server CSV export actions for Students Work (Contacts-shaped shared factory).
 *
 * The export queue writes the authoritative audit row, so no client-reported audit call is wired.
 */
export function useStudentsExportActions({
  tableColumns,
  canExport,
  search,
  filterStatus,
  filterGender,
  quickFilter,
  sortField,
  sortDir,
  viewingDeleted,
  hasActiveFilters,
  selectedIds,
}: UseStudentsExportActionsOptions) {
  const { t, handleError } = useStudentsCrudNotify();

  const buildFilteredQuery = (): StudentsListQuery => ({
    search: search.trim() || undefined,
    status: filterStatus.length > 0 ? filterStatus.join(",") : undefined,
    gender: filterGender || undefined,
    quickFilter: quickFilter === "all" ? undefined : quickFilter,
    sortField: sortField ?? undefined,
    sortDir: sortField ? sortDir : undefined,
  });

  const onError = (err: unknown, scope: string) => {
    handleError(err, scope, "students.exportFailed");
  };

  return useModuleServerCsvExportActions<StudentExportColumn, StudentsListQuery>({
    canExport,
    trashMode: viewingDeleted,
    selectedIds,
    columns: tableColumns,
    filename: t("students.exportFilename"),
    label: t("students.jobs.exportLabelServer"),
    successMessage: t("students.exportSuccess"),
    auditScope: "students.export_audit",
    filteredErrorScope: "students.server_export_csv",
    selectionErrorScope: "students.server_export_csv_selection",
    hasActiveFilters,
    buildFilteredQuery,
    startExport: startServerStudentsCsvExport,
    onError,
  });
}

/** Default Work export columns when registry is unavailable. */
export function defaultStudentsExportColumns(
  t: (key: AppTranslationKey) => string,
  settings?: StudentsSettings | null,
): StudentExportColumn[] {
  const base = DEFAULT_STUDENT_EXPORT_COLUMNS.map((column) => ({
    id: column.id,
    label: t(studentColumnLabelKey(column.id)),
  }));
  return mergeCustomStudentExportColumns(base, settings);
}

const STUDENT_SEED_FIELD_KEYS = new Set(
  Object.values(INITIAL_STUDENT_FIELD_SEED).flatMap((fields) => fields.map((field) => field.key)),
);

/**
 * Every field the Students export can write, plus Setup custom fields: the same columns as the
 * import template (English headers), so an export re-imports without losing data. Matches
 * Contacts, which also exports all fields rather than only the visible table columns.
 * The server still drops fields disabled in Setup. Class sessions stay out (one row per student).
 */
export function allStudentsExportColumns(
  settings?: StudentsSettings | null,
): StudentExportColumn[] {
  const base = studentsTransferSchema.exportColumns
    .filter((column) => column.id !== "sessions")
    .map((column) => ({ id: column.id, label: column.label }));
  // Built-in Setup fields (the linked contact id, relationship/address/education links) are
  // either already exported above or are links with no readable cell: only custom fields remain.
  return mergeCustomStudentExportColumns(base, settings).filter(
    (column) => !STUDENT_SEED_FIELD_KEYS.has(column.id) || base.some((b) => b.id === column.id),
  );
}
