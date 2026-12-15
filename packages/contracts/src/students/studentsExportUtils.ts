/**
 * @file studentsExportUtils.ts
 * @description Students export visibility helpers.
 *
 * Column labels, extractors, and the standard export catalog come from
 * `studentsTransferSchema`. This file only applies tenant field visibility and
 * re-exports the settings/custom-column helpers used by the UI.
 */
import type { FieldDefinition } from "../contacts/contactTypes.js";
import type { StudentsSettings } from "./studentsModuleSettings.js";
import {
  filterExportColumnsByVisibility,
  buildSimpleVisibilityContext,
} from "../dataTransfer/export/filterExportColumns.js";
import type { ExportColumn } from "../dataTransfer/core/exportTypes.js";
import {
  type StudentExportColumn,
  mergeCustomStudentExportColumns,
} from "./studentExportColumns.js";
import {
  DEFAULT_STUDENT_EXPORT_COLUMNS,
  studentColumnLabelKey,
} from "./studentDirectoryColumns.js";

export type { StudentExportColumn };
export { mergeCustomStudentExportColumns, DEFAULT_STUDENT_EXPORT_COLUMNS, studentColumnLabelKey };

/** Column ids that alias a different Setup field key. */
const STUDENT_EXPORT_COLUMN_FIELD_ALIASES: Record<string, string> = {
  parents: "contactRelationships",
  fatherName: "contactRelationships",
  motherName: "contactRelationships",
  guardianName: "contactRelationships",
  sessions: "enrolledSessions",
};

/** Identity columns always exported regardless of Setup field registry. */
const STUDENT_EXPORT_ALWAYS_VISIBLE = new Set(["name", "grNumber", "status", "studentId"]);

function isTabKeyedFieldRegistry(
  fields: StudentsSettings["fields"],
): fields is Record<string, FieldDefinition[]> {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return false;
  const first = Object.values(fields)[0];
  return Array.isArray(first);
}

/**
 * Filters the caller-supplied export columns by tab/field visibility rules from
 * module settings. Callers resolve their column catalog first (the transfer
 * manifest plus tenant custom fields); this function never invents labels.
 */
export function filterStudentExportColumnsForViewer(
  columns: StudentExportColumn[],
  settings: StudentsSettings | null | undefined,
  viewerRole: string,
): StudentExportColumn[] {
  if (!isTabKeyedFieldRegistry(settings?.fields)) return columns;
  const ctx = buildSimpleVisibilityContext(
    settings.fields as Record<string, FieldDefinition[]>,
    settings.formTabs ?? [],
    viewerRole,
    STUDENT_EXPORT_ALWAYS_VISIBLE,
    STUDENT_EXPORT_COLUMN_FIELD_ALIASES,
  );
  return filterExportColumnsByVisibility(columns as ExportColumn[], ctx) as StudentExportColumn[];
}
