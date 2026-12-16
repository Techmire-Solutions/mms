import type { SessionsRepository } from "../repository/sessionsRepository.js";
import { sessionsRepository } from "../repository/sessionsRepositoryAdapter.js";
import { getRequestTenant, getRequestUserId } from "@mms/be-core/http";
import { broadcastCollection } from "@mms/be-core/realtime";
import { createGenericRelationalService } from "@mms/be-core/data";
import { ConflictError, HttpDomainError, ValidationError } from "@mms/be-core/http/errors";
import { isIsoUtcTimestamp } from "@mms/be-core/http";
import { invalidateMultiTierCache } from "@mms/be-core/cache";
import { recordModernAuditEvent } from "@mms/be-core/audit";
import {
  assertSessionEditable,
  workspaceToday,
  type SessionLockContext,
  assertSessionDateRange,
} from "./sessionLockGuard.js";
import { transitionSession } from "./sessionTransitionService.js";
import { createSessionTrashUseCases } from "./sessionTrashUseCases.js";
import { withTenant } from "@mms/db/context";
import { runAfterCommit } from "@mms/db/client";
import { sessionDateBoundsTx } from "../repository/sessionTransitionRepositoryAdapter.js";
import { createSessionReadUseCases } from "./sessionReadUseCases.js";
import { listSessionMessageRecipients } from "../repository/db/sessionMessageRecipientsRepository.js";
import {
  assertSessionOverlapFree,
  loadSessionOverlapExemption,
  type OverlapGuardDependencies,
} from "./sessionOverlapGuard.js";
import {
  endDateBoundViolations,
  sessionRecordSchema,
  type SessionRecord,
  type SessionCreateBody,
  type SessionUpdateBody,
} from "@mms/contracts";
import {
  dedupeTrimmedIds,
  normalizeClassFacultyRoles,
  normalizeSessionStatus,
  normalizeStoredSession,
  type Session,
  type SessionMessageAudience,
  type SessionMessageRecipient,
} from "@mms/contracts";

interface SessionsUseCasesDependencies extends OverlapGuardDependencies {
  findFacultyByIds?: (
    tenant: string,
    ids: string[],
  ) => Promise<Array<{ id: string | number; deletedAt?: unknown }>>;
}

/**
 * Sessions use-cases — composition root binding a {@link SessionsRepository} to
 * every operation. Production uses the default Drizzle-backed `sessionsUseCases`;
 * tests can pass a fake repository to exercise orchestration in isolation.
 */
export function createSessionsUseCases(
  repo: SessionsRepository = sessionsRepository,
  deps?: SessionsUseCasesDependencies,
) {
  const crud = createGenericRelationalService<SessionRecord>({
    repo: {
      listByWorkspace: repo.listSessionsByWorkspace,
      findById: repo.findSessionById,
      save: async (tenant, record) => {
        await repo.saveSession(tenant, record);
      },
    },
    schema: sessionRecordSchema,
    websocketCollection: "sessions",
    idPrefix: "sess",
    normalizeFn: normalizeStoredSession as (record: SessionRecord) => SessionRecord,
  });

  const validateActiveFacultyForeignKeys = async (
    tenant: string,
    record: {
      classes?: Array<{
        facultyId?: string | null;
        facultyRoles?: readonly {
          members?: readonly { facultyId?: string | null }[];
        }[];
      }>;
    },
  ) => {
    const facultyIds = dedupeTrimmedIds(
      (record.classes ?? []).flatMap((c) => [
        ...[c.facultyId].filter((id): id is string => typeof id === "string" && id.length > 0),
        ...(c.facultyRoles ?? []).flatMap((role) =>
          (role.members ?? [])
            .map((member) => member.facultyId)
            .filter((id): id is string => typeof id === "string" && id.length > 0),
        ),
      ]),
    );
    if (facultyIds.length > 0) {
      const getFaculty = deps?.findFacultyByIds ?? (await import("../deps.js")).findFacultyByIds;
      const facultyList = await getFaculty(tenant, facultyIds);
      const activeFacultyIds = new Set(
        facultyList.filter((f: any) => !f.deletedAt).map((f: any) => String(f.id)),
      );
      for (const facultyId of facultyIds) {
        if (!activeFacultyIds.has(facultyId)) {
          const err = new Error("Referenced faculty is archived or does not exist");
          (err as Error & { statusCode: number }).statusCode = 400;
          throw err;
        }
      }
    }
  };

  const reads = createSessionReadUseCases(repo);

  return {
    loadSessions: crud.loadAll,
    loadSessionById: crud.loadById,
    ...reads,
    createSession: async (record: SessionCreateBody | SessionRecord): Promise<SessionRecord> => {
      const tenant = getRequestTenant();
      if (!tenant) throw new Error("Tenant context required");
      const requestedId = typeof record.id === "string" ? record.id.trim() : "";
      // `saveSession` is an upsert; a client-provided id that already exists would replace a
      // started/completed session (and resurrect an archived one) without the lock/restore paths.
      if (requestedId && typeof repo.findSessionById === "function") {
        const existing = await repo.findSessionById(tenant, requestedId);
        if (existing) throw new ConflictError("A record with this id already exists");
      }
      record = {
        ...record,
        classes: record.classes?.map((cls) => ({
          ...cls,
          facultyRoles: normalizeClassFacultyRoles(cls.facultyRoles, cls),
        })),
      } as SessionCreateBody | SessionRecord;
      await validateActiveFacultyForeignKeys(tenant, record);
      assertSessionDateRange(record);
      // A session is born as a draft or an open intake; every later state must be reached through
      // `transitionSession`, otherwise the lifecycle machine is bypassed at creation time.
      const birthStatus = normalizeSessionStatus(record.status);
      if (birthStatus !== "draft" && birthStatus !== "open")
        throw new ValidationError(
          `A session starts as draft or open, not ${birthStatus}; move it through the lifecycle instead`,
        );
      // `allowOverlap` is materialised per row; when it is off, overlapping live sessions are refused.
      const allowOverlap = await loadSessionOverlapExemption(tenant, deps);
      await assertSessionOverlapFree(
        repo,
        tenant,
        { ...record, overlapExempt: allowOverlap },
        allowOverlap,
      );
      return crud.create({
        ...record,
        overlapExempt: allowOverlap,
        status: birthStatus,
      } as SessionRecord);
    },
    updateSessionById: async (
      id: string,
      body: SessionUpdateBody | Partial<SessionRecord>,
      lock: SessionLockContext = { canOverrideLock: false },
      expectedUpdatedAt?: string,
      expectedVersion?: number,
    ): Promise<SessionRecord | null> => {
      const tenant = getRequestTenant();
      if (!tenant) throw new Error("Tenant context required");
      const expected = expectedUpdatedAt?.trim();
      // Strict ISO-8601 UTC: `Date.parse` would also accept offset-less values and parse them in
      // the server's timezone, turning a client timestamp into a different instant.
      if (expected && !isIsoUtcTimestamp(expected))
        throw new ValidationError(
          "x-expected-updated-at must be an ISO-8601 UTC timestamp (for example 2026-03-01T10:00:00.000Z)",
        );
      if (expectedVersion !== undefined && !Number.isInteger(expectedVersion))
        throw new ValidationError("Invalid x-expected-version header");
      const { lockOverrideReason, cancellationReason, ...record } = body as SessionUpdateBody;
      const next = {
        ...record,
        ...(record.status !== undefined ? { status: normalizeSessionStatus(record.status) } : {}),
        ...(Array.isArray(record.classes)
          ? {
              classes: record.classes.map((cls) => ({
                ...cls,
                facultyRoles: normalizeClassFacultyRoles(cls.facultyRoles, cls),
              })),
            }
          : {}),
      };
      await validateActiveFacultyForeignKeys(tenant, next);
      const before = await repo.findSessionById(tenant, id);
      if (!before || before.deletedAt) return null;
      const today = lock.today ?? (await workspaceToday(tenant));
      // The end date may only shrink when no recorded teaching/enrollment falls after the new day.
      const endDateBounds =
        next.endDate !== undefined && (next.endDate ?? "") < (before.endDate ?? "")
          ? await withTenant(tenant, (tx) => sessionDateBoundsTx(tx, tenant, id))
          : null;
      const extraViolations = endDateBounds
        ? endDateBoundViolations({
            previousEndDate: before.endDate,
            nextEndDate: next.endDate,
            lastAttendanceDate: endDateBounds.lastAttendanceDate,
            lastEnrollmentEnd: endDateBounds.lastEnrollmentDate,
            today,
          })
        : [];
      const overridden = assertSessionEditable(
        before,
        { ...before, ...next } as Session,
        {
          ...lock,
          today,
          lockOverrideReason: lockOverrideReason ?? lock.lockOverrideReason,
        },
        extraViolations,
      );
      assertSessionDateRange({ ...before, ...next });
      // A PUT without a concurrency token is an unconditional overwrite — refuse it instead of
      // silently losing a concurrent edit (mms-api-interface §6). Checked after payload validation
      // so an invalid body still reports its own 400 rather than a precondition error.
      if (!expected && expectedVersion === undefined)
        throw new HttpDomainError(
          428,
          "precondition_required",
          "Send x-expected-version (or x-expected-updated-at) with the value you read before saving",
        );
      const allowOverlap = await loadSessionOverlapExemption(tenant, deps);
      await assertSessionOverlapFree(
        repo,
        tenant,
        { ...before, ...next, overlapExempt: allowOverlap },
        allowOverlap,
      );

      const merged: Record<string, unknown> = { ...before };
      for (const [key, value] of Object.entries(next)) {
        if (value !== undefined) merged[key] = value;
      }
      merged.overlapExempt = allowOverlap;
      const normalized = normalizeStoredSession(
        sessionRecordSchema.parse({ ...merged, id }),
      ) as SessionRecord;
      // Enrollments carry their fee without a currency — it is implied by this
      // session at billing time. Changing it would reinterpret every enrolled fee
      // (e.g. PKR 5,000 becomes USD 5,000 in the next generated invoice).
      if (normalized.currency !== before.currency) {
        if (await repo.sessionHasEnrollments(tenant, id)) {
          throw new HttpDomainError(
            422,
            "validation_error",
            "This record has enrollments — create a record in the new currency instead of changing this one",
          );
        }
      }
      const currentStatus = normalizeSessionStatus(before.status);
      const targetStatus =
        next.status !== undefined && next.status !== currentStatus ? next.status : undefined;
      // Content is persisted in the current state; the transition below applies the new state with
      // its guards/side effects, so a rejected transition rolls the whole request back.
      normalized.status = currentStatus;
      // The version predicate lives in the repository's row-locked write (OCC 409).
      const occOptions = {
        ...(expected ? { expectedUpdatedAt: expected } : {}),
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      };
      const savedUpdatedAt = await repo.saveSession(tenant, normalized, {
        ...occOptions,
        // The audit row must prove what changed, not only what the row became.
        auditOldState: before,
      });
      normalized.updatedAt = savedUpdatedAt;
      normalized.version = Number(before.version ?? 1) + 1;
      runAfterCommit(() => broadcastCollection("sessions"));
      runAfterCommit(() =>
        invalidateMultiTierCache({ tenantId: tenant, domain: "sessions", key: id }),
      );
      let result: SessionRecord = normalized;
      if (targetStatus) {
        const transition = await transitionSession(tenant, id, {
          to: targetStatus,
          reason: cancellationReason ?? lockOverrideReason ?? lock.lockOverrideReason,
          actor: { userId: getRequestUserId() ?? null },
          canOverride: lock.canOverrideLock,
        });
        result = transition.session;
      }
      if (overridden.length > 0) {
        await recordModernAuditEvent({
          workspaceSubdomain: tenant,
          tableName: "sessions",
          recordId: id,
          actionType: "UPDATE",
          realUserId: getRequestUserId() ?? undefined,
          oldState: before,
          newState: {
            operation: "lock_override",
            changed: overridden,
            reason: lockOverrideReason ?? lock.lockOverrideReason,
          },
        });
      }
      return result;
    },

    ...createSessionTrashUseCases(repo),

    /**
     * Messaging recipients for one session audience. Read-only: it resolves the audience from the
     * live enrollments / effective-dated staff / timetable rows, so the caller keeps the tenant
     * context it already entered (`withTenant(..., { readOnly: true })`).
     */
    listMessageRecipients: async (
      sessionId: string,
      audience: SessionMessageAudience,
    ): Promise<SessionMessageRecipient[]> => {
      const tenant = getRequestTenant();
      if (!tenant) return [];
      const [session, today] = await Promise.all([
        repo.findSessionById(tenant, sessionId),
        workspaceToday(tenant),
      ]);
      if (!session || session.deletedAt) {
        throw new HttpDomainError(404, "not_found", "Record not found");
      }
      return listSessionMessageRecipients(tenant, sessionId, audience, today);
    },
  };
}

export const sessionsUseCases = createSessionsUseCases();
