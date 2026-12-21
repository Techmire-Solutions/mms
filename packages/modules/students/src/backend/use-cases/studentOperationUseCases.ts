import { loadContactsSummaryByIdsForTenant } from "../deps.js";
import {
  computeNextGrNumber,
  formatTemplateSequence,
  normalizeStudentModulePreferences,
  todayISO,
  STUDENT_STATUS_VALUES,
  type Student,
  type StudentStatus,
  type StudentDuplicateCheckInput,
  type StudentGrNumberSettings,
  type User,
} from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import { runInTransaction } from "@mms/db/client";
import { loadStudentModulePreferences } from "./studentPreferencesService.js";
import { broadcastCollection } from "@mms/be-core/realtime";
import { invalidateMultiTierCache } from "@mms/be-core/cache";
import type { StudentsRepository } from "../repository/studentsRepository.js";
import { studentsRepository } from "../repository/studentsRepositoryAdapter.js";
import { throwGrUniqueConflict } from "./studentNormalizeUseCases.js";
import {
  buildStudentStatusActor,
  collectStatusTransitions,
  recordStudentStatusAuditEvents,
  withdrawEnrollmentsEndedByStatus,
} from "./studentStatusTransitionUseCases.js";
import { reconcileContactSystemTags } from "../deps.js";

import { bulkEnrollStudentsIntoClass, type BulkEnrollInput } from "../deps.js";
export async function computeNextGrNumberForDate(
  regDate: string,
  settings: StudentGrNumberSettings,
  repo: StudentsRepository = studentsRepository,
): Promise<string> {
  const tenant = getRequestTenant();
  if (!tenant) {
    return computeNextGrNumber([], settings, regDate);
  }
  if (repo.previewNextGrNumber) {
    return repo.previewNextGrNumber(tenant, { regDate, settings });
  }
  if (repo.generateNextGrNumber) {
    return repo.generateNextGrNumber(tenant, { regDate, settings });
  }
  const restartAnnually = settings.grNumberRestartAnnually !== false;
  const count = await repo.countNextGrNumber(tenant, { regDate, restartAnnually });
  const template = settings.grNumberTemplate || "{seq}-{year}";
  const digits = settings.grNumberDigits || 4;

  let candidateSeq = count + 1;
  const renderGr = (s: number) => formatTemplateSequence(template, s, digits, regDate);
  let candidateGr = renderGr(candidateSeq);

  let attempts = 0;
  while (attempts < 100) {
    const conflict = await repo.findRegistrationConflict(tenant, { grNumber: candidateGr });
    if (conflict !== "grNumber") break;
    candidateSeq += 1;
    candidateGr = renderGr(candidateSeq);
    attempts += 1;
  }

  return candidateGr;
}

export async function computeNextGrNumberBatchForDate(
  regDate: string,
  count: number,
  settings: StudentGrNumberSettings,
  repo: StudentsRepository = studentsRepository,
): Promise<string[]> {
  if (count <= 0) return [];
  const tenant = getRequestTenant();
  if (tenant && repo.generateNextGrNumberBatch) {
    return repo.generateNextGrNumberBatch(tenant, count, { regDate, settings });
  }
  const results: string[] = [];
  for (let i = 0; i < count; i++) {
    results.push(await computeNextGrNumberForDate(regDate, settings, repo));
  }
  return results;
}

export async function checkStudentRegistrationDuplicate(
  input: StudentDuplicateCheckInput,
  repo: StudentsRepository = studentsRepository,
  tenantOverride?: string,
  options?: { scopedSectionIds?: string[] },
): Promise<{
  reason: "contact" | "email" | "nameDob" | "grNumber" | null;
  /** The saved student the registration duplicates, so the form can name it. */
  match?: { id: string; name: string; grNumber?: string };
}> {
  const tenant = tenantOverride || getRequestTenant();
  if (!tenant) return { reason: null };
  if (!repo.findRegistrationConflictMatch) {
    const reason = options
      ? await repo.findRegistrationConflict(tenant, input, options)
      : await repo.findRegistrationConflict(tenant, input);
    return { reason };
  }
  const found = options
    ? await repo.findRegistrationConflictMatch(tenant, input, options)
    : await repo.findRegistrationConflictMatch(tenant, input);
  if (!found) return { reason: null };
  const [student] = await repo.findByIds(tenant, [found.studentId]);
  const contactId = student?.contactId ? String(student.contactId) : "";
  const [contact] = (
    contactId ? await loadContactsSummaryByIdsForTenant(tenant, [contactId]) : []
  ) as Array<{ name?: string; firstName?: string; lastName?: string }>;
  const name =
    contact?.name?.trim() || [contact?.firstName, contact?.lastName].filter(Boolean).join(" ");
  return {
    reason: found.reason,
    match: {
      id: found.studentId,
      name: name || found.studentId,
      ...(student?.grNumber?.trim() ? { grNumber: student.grNumber.trim() } : {}),
    },
  };
}

/**
 * Bulk status change with the same domain side effects as a single edit.
 *
 * Runs in one transaction so the status write, the enrollment withdrawals it triggers (seat
 * release, waitlist offer, withdrawal invoice settlement) and the per-student audit rows commit
 * together — a withdrawal failure rolls the status change back instead of leaving the two domains
 * disagreeing.
 */
export async function bulkUpdateStudentStatus(
  ids: string[],
  status: string,
  repo: StudentsRepository = studentsRepository,
  user?: User,
): Promise<{ succeeded: number; failed: number }> {
  const tenant = getRequestTenant();
  if (!tenant) return { succeeded: 0, failed: ids.length };

  const normalizedStatus = status.trim().toLowerCase() as StudentStatus;
  if (!STUDENT_STATUS_VALUES.includes(normalizedStatus)) {
    const error = new Error(
      `Invalid status "${status}". Allowed values: ${STUDENT_STATUS_VALUES.join(", ")}`,
    ) as Error & { statusCode: number };
    error.statusCode = 400;
    throw error;
  }

  const uniqueIds = [...new Set(ids.map((id) => String(id).trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return { succeeded: 0, failed: 0 };

  const userId = user?.id ? String(user.id) : undefined;
  const actor = buildStudentStatusActor(user);

  const result = await runInTransaction(async () => {
    const affected = await repo.findByIds(tenant, uniqueIds);
    const previousStatusById = new Map(
      affected.map((student) => [String(student.id), student.status as string | undefined]),
    );
    const statusWrite = userId
      ? await repo.bulkUpdateStatusSql(tenant, uniqueIds, normalizedStatus, userId)
      : await repo.bulkUpdateStatusSql(tenant, uniqueIds, normalizedStatus);

    // The UPDATE filters deleted rows; derive transitions/audit/withdrawals only from the ids it
    // actually wrote so a concurrent delete cannot produce a status-change audit for a dead row.
    const updatedIds = new Set(statusWrite.updatedIds);
    const writtenStudents = affected.filter((student) => updatedIds.has(String(student.id)));
    const transitions = collectStatusTransitions(
      writtenStudents.map((student) => ({ id: String(student.id), status: student.status })),
      normalizedStatus,
    );
    // Status-driven withdrawal is a student-lifecycle cascade (like the
    // soft-delete enrollment cascade), not a user-invoked enrollment write:
    // ending a student's status must end the enrollments it depends on, so this
    // path intentionally does not require `enrollments.write` (the explicit
    // enrollment operations on the students surface are gated separately).
    await withdrawEnrollmentsEndedByStatus(
      tenant,
      transitions.map((transition) => transition.id),
      normalizedStatus,
      previousStatusById,
      actor,
    );
    await reconcileContactSystemTags(
      tenant,
      writtenStudents.flatMap((s) => [
        s.contactId,
        s.fatherContactId,
        s.motherContactId,
        s.guardianContactId,
      ]),
      userId ? { actorId: userId } : undefined,
    );
    await recordStudentStatusAuditEvents(tenant, transitions, userId);
    return {
      succeeded: statusWrite.succeeded,
      failed: uniqueIds.length - statusWrite.succeeded,
    };
  });

  if (result.succeeded > 0) {
    await invalidateMultiTierCache({ tenantId: tenant, domain: "students" });
    await broadcastCollection("students");
  }
  return result;
}

/** Cap per migrate request so Setup backfill stays bounded (re-invoke while hasMore). */
const MIGRATE_GR_CHUNK = 100;

/** Chunked backfill of missing GR numbers for active students (Setup writers). */
export async function migrateStudentsMissingGrNumbers(
  userIdOrRepo?: string | StudentsRepository,
  repoOrUserId?: StudentsRepository | string,
): Promise<{ updated: number; hasMore: boolean }> {
  const tenant = getRequestTenant();
  if (!tenant) return { updated: 0, hasMore: false };

  const userId =
    typeof userIdOrRepo === "string"
      ? userIdOrRepo
      : typeof repoOrUserId === "string"
        ? repoOrUserId
        : undefined;
  const repo =
    typeof userIdOrRepo === "object" && userIdOrRepo !== null
      ? userIdOrRepo
      : typeof repoOrUserId === "object" && repoOrUserId !== null
        ? repoOrUserId
        : studentsRepository;

  const settings = normalizeStudentModulePreferences(await loadStudentModulePreferences());
  // One extra candidate makes `hasMore` exact instead of forcing a second, no-op round trip when
  // exactly one chunk is left.
  const candidates = await repo.listActiveMissingGrNumber(tenant, {
    limit: MIGRATE_GR_CHUNK + 1,
  });
  if (candidates.length === 0) return { updated: 0, hasMore: false };
  const missing = candidates.slice(0, MIGRATE_GR_CHUNK);
  const hasMore = candidates.length > MIGRATE_GR_CHUNK;

  const fallbackDate = todayISO();
  const prefs = {
    grNumberTemplate: settings.grNumberTemplate,
    grNumberDigits: settings.grNumberDigits,
    grNumberRestartAnnually: settings.grNumberRestartAnnually,
  };
  const batchGrs = await computeNextGrNumberBatchForDate(fallbackDate, missing.length, prefs, repo);
  const updates: Student[] = missing.map((row, index) => {
    const grNumber = batchGrs[index];
    if (!grNumber) throw new Error("GR batch generation returned fewer numbers than rows");
    return { ...row, grNumber, updatedBy: userId };
  });
  try {
    // One statement for the whole chunk: the previous loop ran up to 100 separate transactions
    // and could leave a partially-migrated batch behind.
    await repo.bulkSave(tenant, updates);
  } catch (error: unknown) {
    throwGrUniqueConflict(error);
  }

  await broadcastCollection("students");
  return { updated: updates.length, hasMore };
}

/** Students-module entry point; enrollment rows are created/cancelled by the Enrollments domain. */
export async function bulkEnrollStudents(
  input: BulkEnrollInput,
): Promise<{ succeeded: number; failed: number }> {
  const tenant = getRequestTenant();
  if (!tenant) return { succeeded: 0, failed: input.studentIds.length };
  return bulkEnrollStudentsIntoClass(tenant, input);
}
