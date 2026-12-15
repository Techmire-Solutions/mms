import {
  buildCsvContent,
  ensureAppLanguagePack,
  examinationsTransferSchema,
  localizeTransferColumns,
  resolveTransferColumns,
  type Exam,
  type ExaminationTransferEntity,
} from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";
import { examinationsRepository } from "../repository/index.js";

/**
 * Examinations CSV export.
 *
 * The export route has always existed and gated on `hasBackgroundJobRunner("examinations:export")`,
 * but no runner or builder was ever registered — every export was a hard 503. This is the missing
 * server side: paged reads (never a full-table load) and the same column catalogue the route
 * accepts.
 *
 * Rows are exam records, not marks: the CSV import round-trips exam metadata, and marks leave the
 * system only through the marks API (tenant-scoped, permission-gated, audited).
 */

const PAGE_SIZE = 500;
/** Hard ceiling so a pathological tenant cannot buffer an unbounded artifact in the worker. */
const MAX_EXPORT_ROWS = 10_000;

export interface ExaminationsCsvExportOptions {
  columns?: unknown;
  filename?: string;
  language?: string;
  viewerRole?: string;
  allowDeleted?: boolean;
}

export interface ExaminationsCsvExportResult {
  csv: string;
  filename: string;
  count: number;
}

function requireTenant(tenant?: string): string {
  const subdomain = (tenant ?? getRequestTenant())?.trim().toLowerCase();
  if (!subdomain) throw new Error("Tenant context required for an examinations export");
  return subdomain;
}

function examToTransferEntity(
  exam: Exam,
  classNamesById: ReadonlyMap<string, string>,
): ExaminationTransferEntity {
  return {
    title: exam.name,
    subject: exam.subject,
    examDate: exam.date,
    totalMarks: exam.totalMarks,
    passingMarks: exam.passingMarks,
    className: (exam.classIds ?? [])
      .map((classId) => classNamesById.get(classId) ?? classId)
      .join(" | "),
    status: exam.status,
    notes: exam.description,
    classIds: exam.classIds,
    resultsFinalizedAt: exam.resultsFinalizedAt ?? null,
  };
}

function requestedColumnIds(columns: unknown): string[] | undefined {
  if (!Array.isArray(columns)) return undefined;
  return columns
    .map((column) => (column as { id?: unknown }).id)
    .filter((id): id is string => typeof id === "string" && Boolean(id));
}

export async function buildExaminationsCsvExport(
  _query: Record<string, unknown>,
  options: ExaminationsCsvExportOptions,
  tenant?: string,
  signal?: AbortSignal,
): Promise<ExaminationsCsvExportResult> {
  const subdomain = requireTenant(tenant);
  await ensureAppLanguagePack(options.language ?? "en");
  const columns = localizeTransferColumns(
    resolveTransferColumns(
      examinationsTransferSchema.exportColumns,
      requestedColumnIds(options.columns),
    ),
    options.language ?? "en",
  );

  const exams: Exam[] = [];
  for (let offset = 0; exams.length < MAX_EXPORT_ROWS; offset += PAGE_SIZE) {
    // A deploy/shutdown aborts the runner; stop reading instead of building the whole artifact.
    throwIfBackgroundJobAborted(signal);
    const page = await examinationsRepository.listExamsByWorkspace(subdomain, {
      limit: PAGE_SIZE,
      offset,
    });
    exams.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  throwIfBackgroundJobAborted(signal);

  const sessionClasses = await examinationsRepository.listSessionClassNames(subdomain);
  const classNamesById = new Map(sessionClasses.map((entry) => [entry.id, entry.name]));

  return {
    csv: buildCsvContent(
      examinationsTransferSchema.buildGrid(
        exams.map((exam) => examToTransferEntity(exam, classNamesById)),
        columns,
      ),
    ),
    filename: options.filename?.trim() || "examinations.csv",
    count: exams.length,
  };
}
