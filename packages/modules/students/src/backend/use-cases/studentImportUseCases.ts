import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  STUDENT_STATUS_VALUES,
  type studentsTransferSchema,
  type Contact,
  type ImportBatchFn,
  type ImportRowError,
} from "@mms/contracts";
import { runWithTenant } from "@mms/be-core/http";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";
import { broadcastCollection } from "@mms/be-core/realtime";
import { withTenant } from "@mms/db/context";
import { redisGet, redisSet, redisDel } from "@mms/be-core/redis";
import { upsertContact } from "../deps.js";
import {
  describeStudentImportContactConflict,
  matchStudentImportContact,
} from "./studentImportContactMatch.js";
import { createStudent } from "./studentWriteUseCases.js";
import {
  describeSkippedStudentDuplicate,
  findExistingStudentsForImport,
} from "./studentImportExisting.js";
import { applyStudentImportUpdate } from "./studentImportUpdate.js";

/** One validated CSV row as produced by the students transfer manifest. */
export type StudentImportRow = z.infer<typeof studentsTransferSchema.importRowSchema>;

const STUDENT_STATUS_SET = new Set<string>(STUDENT_STATUS_VALUES);

/**
 * Resolves the person contact for an imported row.
 *
 * Student identity (name, gender, DOB, phone, email, city, CNIC) lives on the linked contact, so an
 * import that skipped this step would create students whose name is unrecoverable. A saved contact
 * with the row's phone/email/CNIC and the same name is reused (import must not fork duplicate
 * people). A value that belongs to a differently named person is a row error: linking would attach
 * the student to the wrong person. Otherwise a contact is created from the row's identity fields.
 */
async function resolveImportContact(
  row: StudentImportRow,
): Promise<{ contactId: string } | { failed: string }> {
  const match = await matchStudentImportContact(row);
  if (match.kind === "same") return { contactId: match.contactId };
  if (match.kind === "other") return { failed: describeStudentImportContactConflict(match) };

  const phone = row.phone?.trim() ?? "";
  const email = row.email?.trim() ?? "";
  const name = (row.name ?? "").trim();
  const [firstName, ...rest] = name.split(/\s+/);
  const contact: Contact = {
    id: randomUUID(),
    name,
    firstName: firstName ?? name,
    lastName: rest.join(" ") || undefined,
    fatherName: row.fatherName?.trim() || undefined,
    gender: row.gender || undefined,
    dob: row.dob || undefined,
    cnic: row.cnic || undefined,
    city: row.city || undefined,
    phone: phone || undefined,
    email: email || undefined,
  };
  const saved = await upsertContact(contact);
  return { contactId: String(saved.contact.id) };
}

/** Student columns sourced from the row; unknown (custom) keys flow through untouched. */
function buildImportPayload(row: StudentImportRow, contactId: string): Record<string, unknown> {
  return {
    ...row,
    contactId,
    // Contact-owned identity is not duplicated onto the student row.
    name: undefined,
    gender: undefined,
    dob: undefined,
    phone: undefined,
    email: undefined,
    city: undefined,
    cnic: undefined,
    fatherName: undefined,
    motherName: undefined,
    guardianName: undefined,
    // Enrollments are owned by the Enrollments module — never created from a student import.
    enrolledSessions: undefined,
    grNumber: row.grNumber?.trim() || undefined,
    studentId: row.studentId?.trim() || undefined,
    status: row.status?.trim() ? row.status.trim().toLowerCase() : undefined,
    registeredDate: row.registeredDate?.trim() || undefined,
    notes: row.notes?.trim() || undefined,
    discountType: row.discountType?.trim() || undefined,
  };
}

/**
 * Persists one validated chunk of the students CSV import.
 *
 * Each row becomes a person contact (reused when the phone/email/CNIC already exists) plus a student
 * linked to it, through the same `createStudent` domain path as the REST API — so GR auto-generation,
 * the strict write allowlist, GR/Student-ID uniqueness and contact-tag reconciliation all apply.
 *
 * Checkpointing: saves progress to Redis so worker retries resume without duplicating already-persisted rows.
 * Row failures are collected and reported by position instead of failing the whole batch.
 */
export const importStudentRows: ImportBatchFn<StudentImportRow> = async (rows, ctx) => {
  const checkpointKey = ctx.jobId ? `mms:${ctx.tenant}:import-checkpoint:${ctx.jobId}` : null;
  const chunkStart = ctx.offset ?? 0;
  const chunkSize = rows.length;
  if (chunkSize === 0) return { imported: 0 };
  const hasSourceRows = Array.isArray(ctx.rowNumbers) && ctx.rowNumbers.length === chunkSize;
  const sourceRowAt = (index: number): number =>
    (hasSourceRows ? ctx.rowNumbers![index]! : null) ?? chunkStart + index + 1;

  // The checkpoint stores the last source-file row number processed for this job. The pipeline
  // can skip validation/transform failures between chunks, so a raw chunk offset plus a local
  // index is not a stable identifier; prefer the pipeline-provided source row numbers.
  let checkpoint = 0;
  if (checkpointKey) {
    try {
      const saved = Number(await redisGet(checkpointKey));
      if (Number.isFinite(saved) && saved > 0) checkpoint = saved;
    } catch {
      checkpoint = 0;
    }
  }

  if (checkpoint >= sourceRowAt(chunkSize - 1)) {
    // A previous attempt already persisted this whole chunk.
    return { imported: chunkSize };
  }

  let startIndex = 0;
  if (hasSourceRows) {
    while (startIndex < chunkSize && sourceRowAt(startIndex) <= checkpoint) startIndex += 1;
  } else {
    startIndex = checkpoint > chunkStart ? checkpoint - chunkStart : 0;
  }
  const errors: ImportRowError[] = [];
  // Rows matching a saved student are skipped unless the user chose to update them.
  const existingPolicy = ctx.existingPolicy ?? "skip";
  let added = 0;
  let updated = 0;
  let imported = startIndex; // rows before startIndex were persisted by an earlier attempt
  // A row-level persistence failure freezes the checkpoint at the last contiguous success:
  // the retry then re-attempts that row instead of silently skipping it.
  let blocked = false;

  const advanceCheckpoint = async (absoluteProcessed: number): Promise<void> => {
    if (!checkpointKey || blocked) return;
    try {
      await redisSet(checkpointKey, String(absoluteProcessed), 86400);
    } catch {
      // Non-fatal: the next success rewrites it.
    }
  };

  for (let index = startIndex; index < chunkSize; index += 1) {
    throwIfBackgroundJobAborted(ctx.signal);
    const row = rows[index]!;
    // `ctx.rowNumbers` carries the exact source row after validation/transform removed rows.
    // The fallback keeps direct `importStudentRows` callers (no pipeline context) working.
    const rowNumber = sourceRowAt(index);
    const name = (row.name ?? "").trim();
    if (!name) {
      errors.push({ row: rowNumber, reason: "Name is required" });
      // Deterministic validation failures never persist, so they count as processed.
      await advanceCheckpoint(rowNumber);
      continue;
    }
    if (row.status && !STUDENT_STATUS_SET.has(row.status.trim().toLowerCase())) {
      errors.push({
        row: rowNumber,
        reason: `Invalid status "${row.status}". Allowed values: ${STUDENT_STATUS_VALUES.join(", ")}`,
      });
      await advanceCheckpoint(rowNumber);
      continue;
    }

    try {
      const outcome = await runWithTenant(ctx.tenant, () =>
        withTenant(
          ctx.tenant,
          async (): Promise<"added" | "updated" | { skipped: string } | { failed: string }> => {
            // Checked per row so a person repeated later in the same file is caught too.
            const [match] = await findExistingStudentsForImport(ctx.tenant, [row]);
            if (match && existingPolicy === "skip") {
              return { skipped: describeSkippedStudentDuplicate(match) };
            }
            if (match) {
              await applyStudentImportUpdate(match.existingId, row, ctx.userId);
              return "updated";
            }
            const contact = await resolveImportContact(row);
            if ("failed" in contact) return contact;
            await createStudent(buildImportPayload(row, contact.contactId), {
              actorId: ctx.userId,
              // One live-push per chunk (below) instead of one per imported row.
              deferBroadcast: true,
            });
            return "added";
          },
          { readOnly: false },
        ),
      );
      if (typeof outcome === "object") {
        // A deterministic row outcome (skip or conflict): nothing persisted, so it counts as processed.
        errors.push(
          "skipped" in outcome
            ? { row: rowNumber, reason: outcome.skipped, kind: "duplicate" }
            : { row: rowNumber, reason: outcome.failed },
        );
        await advanceCheckpoint(rowNumber);
        continue;
      }
      if (outcome === "added") added += 1;
      else updated += 1;
      imported += 1;
      if ((index + 1) % 20 === 0) {
        await advanceCheckpoint(rowNumber);
      }
      if (ctx.updateProgress && (index + 1) % 10 === 0) {
        void ctx.updateProgress(index + 1, rows.length).catch(() => {});
      }
    } catch (error: unknown) {
      blocked = true;
      errors.push({
        row: rowNumber,
        reason: error instanceof Error ? error.message : "Import failed",
      });
    }
  }

  // Persist the final contiguous source-row position for this chunk so a crash between batches
  // does not replay up to 19 already-imported rows.
  if (!blocked) await advanceCheckpoint(sourceRowAt(chunkSize - 1));

  // Cleanup only when the whole file is done; earlier chunks keep the checkpoint for retries.
  const sourceRowTotal =
    ctx.total === undefined ? undefined : ctx.total + (ctx.rowNumberOffset ?? 0);
  const isLastChunk = sourceRowTotal === undefined || sourceRowAt(chunkSize - 1) >= sourceRowTotal;
  if (checkpointKey && isLastChunk && !blocked) {
    try {
      await redisDel(checkpointKey);
    } catch {
      // Non-fatal
    }
  }

  if (imported > 0) await broadcastCollection("students");

  return {
    imported,
    // The split is exact only when no earlier attempt of this chunk was resumed.
    ...(startIndex === 0 ? { added, updated } : {}),
    errors: errors.length > 0 ? errors : undefined,
  };
};
