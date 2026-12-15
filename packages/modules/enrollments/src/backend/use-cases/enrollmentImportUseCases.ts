import { randomUUID } from "node:crypto";
import {
  enrollmentImportRowSchema,
  validateImportRows,
  type ImportBatchFn,
  type ImportRowError,
} from "@mms/contracts";
import { runWithTenant } from "@mms/be-core/http";
import { todayInTimeZone } from "@mms/be-core/http";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";
import { getTimezoneForImport } from "../repository/enrollmentImportRepository.js";
import { enrollmentsUseCases } from "./enrollmentsUseCases.js";
import { planEnrollmentImport, type EnrollmentImportRow } from "./enrollmentImportPlan.js";

export type { EnrollmentImportRow } from "./enrollmentImportPlan.js";

/**
 * Enrollment CSV import persistence.
 *
 * Resolution is prefetched in three queries per batch (students, sessions, live pairs) and
 * duplicate rows are reported instead of silently double-counted; each enrollment still goes
 * through the audited domain create path, so rules/capacity/audit stay intact.
 */
export const importEnrollmentRows: ImportBatchFn<EnrollmentImportRow> = async (rows, ctx) => {
  const today = todayInTimeZone(await getTimezoneForImport(ctx.tenant));
  throwIfBackgroundJobAborted(ctx.signal);
  const plan = await planEnrollmentImport(ctx.tenant, rows, ctx.offset ?? 0, ctx.rowNumbers);
  const errors = [...plan.errors];
  let imported = 0;

  for (let index = 0; index < plan.planned.length; index += 1) {
    throwIfBackgroundJobAborted(ctx.signal);
    const planned = plan.planned[index]!;
    try {
      await runWithTenant(ctx.tenant, () =>
        // The import plan already computed and range-checked the authoritative fee server-side
        // (including any per-row CSV overrides), so the create path must not recompute it.
        enrollmentsUseCases.createEnrollment(
          {
            id: randomUUID(),
            studentId: planned.studentId,
            studentName: planned.studentName,
            sessionId: planned.session.id,
            sessionName: planned.session.name,
            classId: planned.cls.id,
            className: planned.cls.name ?? "",
            ...(planned.sectionId ? { sectionId: planned.sectionId } : {}),
            enrolledDate: planned.enrolledDate || today,
            baseFee: planned.baseFee,
            discountType: planned.discountType,
            discountLabel: planned.discountLabel,
            discountPct: planned.discountPct,
            discountAmt: planned.discountAmt,
            finalFee: planned.finalFee,
            status: planned.status,
            paymentStatus: planned.paymentStatus,
            notes: planned.notes,
            invoiceId: null,
            timeline: [],
          },
          { canOverrideFees: true },
        ),
      );
      imported += 1;
    } catch (error) {
      errors.push({
        row: planned.rowNumber,
        reason: error instanceof Error ? error.message : "Enrollment failed",
      });
    }
    if ((imported + errors.length) % 25 === 0) {
      await ctx.updateProgress(imported + errors.length, Math.max(rows.length, 1));
    }
  }

  return { imported, errors };
};

/** Read-only pre-flight: resolves the whole batch and reports row errors/duplicates. */
export async function preflightEnrollmentImport(
  tenant: string,
  rows: readonly unknown[],
  sourceRowOffset = 0,
): Promise<{
  total: number;
  valid: number;
  invalid: number;
  duplicates: number;
  errors: ImportRowError[];
  preview: Array<{
    row: number;
    studentId: string;
    sessionId: string;
    classId: string;
    status: string;
  }>;
}> {
  // The shared preflight body accepts untrusted rows so the schema can report per-row
  // errors instead of rejecting the whole batch. Domain resolution then runs only on
  // those valid rows, preserving their original source row numbers.
  const validation = validateImportRows([...rows], enrollmentImportRowSchema);
  const schemaErrors = validation.errors.map((error) => ({
    ...error,
    row: error.row + sourceRowOffset,
  }));
  const rowNumbers = validation.rowNumbers.map((row) => row + sourceRowOffset);
  const plan = await planEnrollmentImport(
    tenant,
    validation.valid as EnrollmentImportRow[],
    0,
    rowNumbers,
  );
  const errors = [...schemaErrors, ...plan.errors];
  const invalidRows = new Set(errors.map((error) => error.row));
  return {
    total: rows.length,
    valid: Math.max(rows.length - invalidRows.size, 0),
    invalid: invalidRows.size,
    duplicates: plan.duplicates,
    errors: errors.slice(0, 500),
    preview: plan.planned.slice(0, 20).map((item) => ({
      row: item.rowNumber,
      studentId: item.studentId,
      sessionId: item.session.id,
      classId: item.cls.id,
      status: item.status,
    })),
  };
}
