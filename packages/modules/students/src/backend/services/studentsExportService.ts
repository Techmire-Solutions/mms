/**
 * @file studentsExportService.ts
 * @description Students module export service — wired to `createModuleExportService`.
 *
 * Uses the format-aware factory so JSON/XLSX exports are available alongside
 * the existing CSV streaming path.
 */
import {
  STUDENTS_MODULE_MANIFEST,
  buildCsvContent,
  filterStudentExportColumnsForViewer,
  mergeCustomStudentExportColumns,
  resolveStudentClearanceForRole,
  resolveStudentsFieldConfigSnapshot,
  resolveTransferColumns,
  sanitizeStudentsForViewer,
  studentsTransferSchema,
  type Student,
  type StudentClearanceOptions,
  type StudentExportColumn,
  type StudentsFieldConfigSnapshot,
  type StudentsListQuery,
  type StudentsSettings,
  type WorkspaceRole,
} from "@mms/contracts";
import {
  createModuleExportService,
  type ModuleExportQueryInput,
  type ModuleExportOptions,
  type ModuleExportResult,
} from "@mms/be-core/jobs/exports";
import { normalizeIncludeDeletedFlag } from "@mms/be-core/jobs/exports";
import { loadStudentFieldConfig } from "../use-cases/studentConfigService.js";
import {
  loadStudentSessionNames,
  loadStudentsByIds,
  loadStudentsPage,
} from "../use-cases/studentUseCases.js";

export type StudentsExportQueryInput = ModuleExportQueryInput<StudentsListQuery>;
export type StudentsCsvExportOptions = ModuleExportOptions<StudentExportColumn>;
export type StudentsCsvExportResult = ModuleExportResult;

type StudentsExportContext = {
  viewerRole: string;
  roleCatalog?: readonly WorkspaceRole[];
  snapshot: StudentsFieldConfigSnapshot;
  clearance: StudentClearanceOptions;
  sessionNames: ReadonlyMap<string, string>;
};

const SESSION_COLUMN_IDS = new Set(["enrolledSessions", "sessions"]);

/** Students store session ids; the file shows the names a person recognises. */
function withSessionNames(rows: Student[], names: ReadonlyMap<string, string>): Student[] {
  if (names.size === 0) return rows;
  return rows.map((row) =>
    Array.isArray(row.enrolledSessions)
      ? { ...row, enrolledSessions: row.enrolledSessions.map((id) => names.get(id) ?? id) }
      : row,
  );
}

async function prepareStudentsExport(
  options: StudentsCsvExportOptions,
): Promise<{ columns: StudentExportColumn[]; context: StudentsExportContext }> {
  const settings = (await loadStudentFieldConfig()) as StudentsSettings | null;
  const serverCatalog = mergeCustomStudentExportColumns(
    studentsTransferSchema.exportColumns as StudentExportColumn[],
    settings,
  );
  // The browser selects column ids only. Labels and allowed fields are resolved
  // here from the transfer manifest (plus the tenant's custom-field settings).
  const requestedColumns = resolveTransferColumns(
    serverCatalog,
    options.columns?.map((column) => column.id),
  ) as StudentExportColumn[];
  const clearance = resolveStudentClearanceForRole(options.viewerRole, options.roleCatalog);
  const filtered = filterStudentExportColumnsForViewer(
    requestedColumns,
    settings,
    options.viewerRole,
  );
  // The sanitizer removes notes for roles without notes clearance; drop the column too so an
  // export never carries an always-empty field the viewer cannot read.
  const columns = clearance.canViewNotes
    ? filtered
    : filtered.filter((column) => column.id !== "notes");
  return {
    columns,
    context: {
      viewerRole: options.viewerRole,
      roleCatalog: options.roleCatalog,
      snapshot: resolveStudentsFieldConfigSnapshot(settings),
      clearance,
      sessionNames: columns.some((column) => SESSION_COLUMN_IDS.has(column.id))
        ? await loadStudentSessionNames()
        : new Map(),
    },
  };
}

const studentsCsv = createModuleExportService<
  Student,
  StudentsExportQueryInput,
  StudentExportColumn,
  StudentsExportContext
>({
  manifest: STUDENTS_MODULE_MANIFEST,
  normalizeQuery: (query, allowDeleted) => ({
    ...query,
    includeDeleted: normalizeIncludeDeletedFlag(query.includeDeleted, allowDeleted),
  }),
  prepareExport: prepareStudentsExport,
  sanitizeRows: (rows, context) =>
    withSessionNames(
      sanitizeStudentsForViewer(rows, context.viewerRole, context.snapshot, context.clearance),
      context.sessionNames,
    ),
  loadByIds: loadStudentsByIds,
  loadPage: async (query, page, limit, afterId) => {
    const pageResult = await loadStudentsPage({
      ...query,
      page,
      limit,
      afterId,
      skipCount: true,
    } as never);
    return {
      rows: pageResult.students as Student[],
      hasMore: pageResult.hasMore,
      nextCursor: (pageResult as { nextCursor?: string }).nextCursor,
    };
  },
  yieldDataChunks: (students, columns, chunkSize) => {
    function* gen(): Generator<string, void, undefined> {
      for (let i = 0; i < students.length; i += chunkSize) {
        const chunk = students.slice(i, i + chunkSize);
        const dataRows = studentsTransferSchema.buildGrid(chunk, columns).slice(1);
        if (dataRows.length > 0) {
          yield "\n" + buildCsvContent(dataRows);
        }
      }
    }
    return gen();
  },
  // Enables JSON and XLSX export paths via createModuleExportService.buildExport
  extractCell: studentsTransferSchema.extractCell,
});

export const generateStudentsCsvStreamChunks = studentsCsv.generateStreamChunks;
export const buildStudentsCsvExport = studentsCsv.buildExport as (
  query: StudentsExportQueryInput,
  options: StudentsCsvExportOptions,
) => Promise<StudentsCsvExportResult>;
