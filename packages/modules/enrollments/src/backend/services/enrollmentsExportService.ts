import {
  ENROLLMENTS_MODULE_MANIFEST,
  buildCsvContent,
  enrollmentsTransferSchema,
  resolveTransferColumns,
  type Enrollment,
  type EnrollmentExportColumn,
  type EnrollmentTransferEntity,
  type EnrollmentsListQuery,
} from "@mms/contracts";
import {
  createModuleExportService,
  type ModuleExportQueryInput,
  type ModuleExportOptions,
  type ModuleExportResult,
} from "@mms/be-core/jobs/exports";
import { normalizeIncludeDeletedFlag } from "@mms/be-core/jobs/exports";
import { loadEnrollmentsByIds, loadEnrollmentsPage } from "./enrollmentService.js";

export type EnrollmentsExportQueryInput = ModuleExportQueryInput<EnrollmentsListQuery>;
export type EnrollmentsExportOptions = ModuleExportOptions<EnrollmentExportColumn>;
export type EnrollmentsExportResult = ModuleExportResult;
export type EnrollmentsCsvExportOptions = EnrollmentsExportOptions;
export type EnrollmentsCsvExportResult = EnrollmentsExportResult;

function enrollmentToTransferEntity(enrollment: Enrollment): EnrollmentTransferEntity {
  const timeline = enrollment.timeline ?? [];
  return {
    studentName: enrollment.studentName ?? "",
    studentId: enrollment.studentId,
    sessionName: enrollment.sessionName ?? "",
    sessionId: enrollment.sessionId,
    className: enrollment.className,
    classId: enrollment.classId,
    sectionId: enrollment.sectionId,
    enrolledDate: enrollment.enrolledDate,
    baseFee: enrollment.baseFee,
    discountType: enrollment.discountType,
    discountLabel: enrollment.discountLabel,
    discountPct: enrollment.discountPct,
    discountAmt: enrollment.discountAmt,
    finalFee: enrollment.finalFee,
    status: enrollment.status,
    paymentStatus: enrollment.paymentStatus,
    invoiceId: enrollment.invoiceId ?? "",
    notes: enrollment.notes,
    timelineCount: String(timeline.length),
    timelineSummary: timeline.map((item) => `${item.ts}: ${item.event} (${item.by})`).join("; "),
  };
}

async function prepareEnrollmentsExport(
  options: EnrollmentsExportOptions,
): Promise<{ columns: EnrollmentExportColumn[]; context: undefined }> {
  const columns = resolveTransferColumns(
    enrollmentsTransferSchema.exportColumns,
    options.columns?.map((column) => column.id).filter((id): id is string => Boolean(id)),
  );
  return { columns, context: undefined };
}

const enrollmentsCsv = createModuleExportService<
  Enrollment,
  EnrollmentsExportQueryInput,
  EnrollmentExportColumn
>({
  manifest: ENROLLMENTS_MODULE_MANIFEST,
  normalizeQuery: (query, allowDeleted) => ({
    ...query,
    includeDeleted: normalizeIncludeDeletedFlag(query.includeDeleted, allowDeleted),
  }),
  prepareExport: prepareEnrollmentsExport,
  loadByIds: (ids) => loadEnrollmentsByIds(ids) as Promise<Enrollment[]>,
  loadPage: async (query, page, limit, afterId) => {
    const pageResult = await loadEnrollmentsPage({
      ...query,
      page,
      limit,
      afterId,
      skipCount: true,
    } as never);
    return {
      rows: pageResult.enrollments as Enrollment[],
      hasMore: pageResult.hasMore,
      nextCursor: (pageResult as { nextCursor?: string }).nextCursor,
    };
  },
  yieldDataChunks: (enrollments, columns, chunkSize) => {
    function* gen(): Generator<string, void, undefined> {
      for (let i = 0; i < enrollments.length; i += chunkSize) {
        const chunk = enrollments.slice(i, i + chunkSize);
        const dataRows = enrollmentsTransferSchema
          .buildGrid(chunk.map(enrollmentToTransferEntity), columns)
          .slice(1);
        if (dataRows.length > 0) {
          yield "\n" + buildCsvContent(dataRows);
        }
      }
    }
    return gen();
  },
  extractCell: (enrollment, columnId) =>
    enrollmentsTransferSchema.extractCell(enrollmentToTransferEntity(enrollment), columnId),
});

export const generateEnrollmentsCsvStreamChunks = enrollmentsCsv.generateStreamChunks;
export const streamEnrollmentsCsvExport = enrollmentsCsv.streamExport;
export const buildEnrollmentsCsvExport = enrollmentsCsv.buildExport as (
  query: EnrollmentsExportQueryInput,
  options: EnrollmentsExportOptions,
) => Promise<EnrollmentsExportResult>;
