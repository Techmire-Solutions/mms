import {
  ATTENDANCE_MODULE_MANIFEST,
  attendanceTransferSchema,
  buildCsvContent,
  resolveTransferColumns,
  type AttendanceListQuery,
  type AttendanceRecord,
  type AttendanceTransferEntity,
  type ExportColumn,
} from "@mms/contracts";
import {
  createModuleExportService,
  type ModuleExportOptions,
  type ModuleExportQueryInput,
  type ModuleExportResult,
} from "@mms/be-core/jobs/exports";
import { normalizeIncludeDeletedFlag } from "@mms/be-core/jobs/exports";
import { getRequestTenant } from "@mms/be-core/http";
import { attendanceRepository } from "../repository/attendanceRepositoryAdapter.js";

/**
 * Attendance CSV/JSON/XLSX export.
 *
 * The export route has always existed and enqueued `attendance:export`, but no runner or builder was
 * ever registered, so every export job dead-lettered after three attempts. This is the missing
 * server side: paged reads (never a full-table load), a fixed column catalog, and the same
 * `createModuleExportService` contract the other modules use.
 */

export type AttendanceExportQueryInput = ModuleExportQueryInput<AttendanceListQuery>;
export type AttendanceExportColumn = ExportColumn;
export type AttendanceExportOptions = ModuleExportOptions<AttendanceExportColumn>;
export type AttendanceExportResult = ModuleExportResult;

function attendanceToTransferEntity(record: AttendanceRecord): AttendanceTransferEntity {
  return {
    date: record.date ?? "",
    personName: record.studentName ?? "",
    personType: "student",
    sessionName: record.sessionName ?? "",
    className: "",
    status: record.status ?? "",
    notes: record.notes ?? "",
    studentName: record.studentName ?? "",
    studentId: record.studentId ?? "",
    rollNo: record.rollNo ?? "",
    timeIn: record.timeIn ?? "",
    timeOut: record.timeOut ?? "",
    classId: record.classId ?? "",
    sectionId: record.sectionId ?? "",
    markedBy: record.markedBy ?? "",
  };
}

function requireTenant(): string {
  const tenant = getRequestTenant()?.trim().toLowerCase();
  if (!tenant) throw new Error("Tenant context required for an attendance export");
  return tenant;
}

const attendanceExport = createModuleExportService<
  AttendanceRecord,
  AttendanceExportQueryInput,
  AttendanceExportColumn
>({
  manifest: ATTENDANCE_MODULE_MANIFEST,
  normalizeQuery: (query, allowDeleted) => ({
    ...query,
    includeDeleted: normalizeIncludeDeletedFlag(query.includeDeleted, allowDeleted),
  }),
  prepareExport: (options) => ({
    // The manifest catalog is the allowlist: a client-supplied column outside it is
    // dropped and a client-supplied label is never used as a header.
    columns: resolveTransferColumns(
      attendanceTransferSchema.exportColumns,
      options.columns?.map((column) => column.id).filter((id): id is string => Boolean(id)),
    ),
    context: undefined,
  }),
  loadByIds: async (ids) => attendanceRepository.findAttendanceRecordsByIds(requireTenant(), ids),
  loadPage: async (query, page, limit, afterId) => {
    const result = await attendanceRepository.listAttendancePage(requireTenant(), {
      ...query,
      page,
      limit,
      skipCount: true,
      ...(afterId ? { afterId } : {}),
    } as AttendanceListQuery & { afterId?: string; skipCount?: boolean });
    return {
      rows: result.records,
      hasMore: result.hasMore,
      nextCursor: (result as { nextCursor?: string }).nextCursor,
    };
  },
  yieldDataChunks: (records, columns, chunkSize) => {
    function* gen(): Generator<string, void, undefined> {
      for (let index = 0; index < records.length; index += chunkSize) {
        const chunk = records.slice(index, index + chunkSize);
        const grid = attendanceTransferSchema.buildGrid(
          chunk.map(attendanceToTransferEntity),
          columns,
        );
        // The grid carries the header row first; the stream writes it once.
        const dataRows = grid.slice(1);
        if (dataRows.length > 0) yield `\n${buildCsvContent(dataRows)}`;
      }
    }
    return gen();
  },
  extractCell: (record, columnId) =>
    attendanceTransferSchema.extractCell(attendanceToTransferEntity(record), columnId),
});

export const generateAttendanceCsvStreamChunks = attendanceExport.generateStreamChunks;
export const streamAttendanceCsvExport = attendanceExport.streamExport;
export const buildAttendanceCsvExport = attendanceExport.buildExport as (
  query: AttendanceExportQueryInput,
  options: AttendanceExportOptions,
) => Promise<AttendanceExportResult>;
