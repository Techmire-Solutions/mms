import { dedupeTrimmedIds, type Faculty } from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import { runInTransaction } from "@mms/db/client";
import { broadcastCollection } from "@mms/be-core/realtime";
import type { FacultyRepository } from "../repository/facultyRepository.js";
import { facultyRepository } from "../repository/facultyRepositoryAdapter.js";
import { ConflictError } from "@mms/be-core/http/errors";
import { isUniqueViolation } from "@mms/be-core/http/errors";
import { buildRestoredRecord, nowIso } from "@mms/db/soft-delete";
import { emitOutboxEvent, emitOutboxEvents } from "@mms/be-core/data/outbox";
import { cascadeRestoreFacultyAssignments } from "../repository/db/facultyAssignmentCascade.js";
import { cascadeRestoreFacultyEmployments } from "../repository/db/facultyEmploymentRepository.js";
import { cascadeRestoreFacultyEmployDesignations } from "../repository/db/facultyEmployDesignationRepository.js";
import { reconcileFacultyContactsByFacultyIds } from "../deps.js";
import { appendCollectionAuditInTx } from "@mms/be-core/audit/collection-audit";
import { clearAccountDeletedState } from "@mms/be-core/auth";

export async function restoreFacultyById(
  id: string,
  userId?: string,
  repo: FacultyRepository = facultyRepository,
): Promise<Faculty | null> {
  const restored = await runInTransaction(async () => {
    const tenant = getRequestTenant();
    if (!tenant) return null;
    const existing = await repo.findById(tenant, id);
    if (!existing) return null;
    if (!existing.deletedAt) return existing;

    if (existing.employeeId) {
      const conflict = await repo.findRegistrationConflict(tenant, {
        excludeId: id,
        employeeId: existing.employeeId,
      });
      if (conflict === "employeeId") {
        throw new ConflictError(
          `Employee ID ${existing.employeeId} is already in use by another active faculty`,
        );
      }
    }

    const next = buildRestoredRecord(existing, userId);
    try {
      await repo.save(tenant, next);
      await cascadeRestoreFacultyAssignments(tenant, [id], userId);
      await cascadeRestoreFacultyEmployments(tenant, [id], userId);
      await cascadeRestoreFacultyEmployDesignations(tenant, [id], userId);
    } catch (err: unknown) {
      if (
        isUniqueViolation(err) ||
        (typeof err === "object" &&
          err !== null &&
          "code" in err &&
          (err as { code: unknown }).code === "23505")
      ) {
        throw new ConflictError(
          "Cannot restore faculty: active record with this unique identifier already exists",
        );
      }
      throw err;
    }

    const restoredAt = next.restoredAt ?? nowIso();
    await emitOutboxEvent("entity.restored", {
      entityType: "faculty",
      entityId: String(id),
      tenantId: tenant,
      restoredAt,
      restoredBy: userId ?? "unknown",
      version: Date.now(),
    });
    await reconcileFacultyContactsByFacultyIds(tenant, [String(id)], { actorId: userId });
    // Authoritative audit row commits or rolls back with the restore.
    await appendCollectionAuditInTx({
      tenant,
      tableName: "faculty",
      recordId: String(id),
      action: "faculty.restore",
      summary: `Restored faculty member ${String(id)}`,
      realUserId: userId ?? null,
      subjectId: String(id),
    });

    return next;
  });

  if (restored) {
    const tenant = getRequestTenant();
    if (tenant && restored.userId) {
      await clearAccountDeletedState(tenant, [restored.userId]);
    }
    await broadcastCollection("faculty");
  }
  return restored;
}

export async function bulkRestoreFaculty(
  ids: string[],
  userId?: string,
  repo: FacultyRepository = facultyRepository,
): Promise<{ succeeded: number; failed: number }> {
  const uniqueIds = dedupeTrimmedIds(ids);
  if (uniqueIds.length === 0) return { succeeded: 0, failed: 0 };
  const result = await runInTransaction(async () => {
    const tenant = getRequestTenant();
    if (!tenant) return { succeeded: 0, failed: uniqueIds.length, userIds: [] as string[] };
    let succeeded = 0;
    let failed = 0;
    const toSave: Faculty[] = [];

    const existingMembers = await repo.findByIds(tenant, uniqueIds);
    const existingMap = new Map(existingMembers.map((m) => [String(m.id), m]));

    for (const id of uniqueIds) {
      const existing = existingMap.get(id);
      if (!existing || !existing.deletedAt) {
        failed += 1;
        continue;
      }
      toSave.push(buildRestoredRecord(existing, userId));
      succeeded += 1;
    }

    if (toSave.length > 0) {
      try {
        await repo.bulkSave(tenant, toSave);
        await cascadeRestoreFacultyAssignments(
          tenant,
          toSave.map((m) => String(m.id)),
          userId,
        );
        await cascadeRestoreFacultyEmployments(
          tenant,
          toSave.map((m) => String(m.id)),
          userId,
        );
        await cascadeRestoreFacultyEmployDesignations(
          tenant,
          toSave.map((m) => String(m.id)),
          userId,
        );
      } catch (err: unknown) {
        if (
          isUniqueViolation(err) ||
          (typeof err === "object" &&
            err !== null &&
            "code" in err &&
            (err as { code: unknown }).code === "23505")
        ) {
          throw new ConflictError(
            "Cannot restore faculty: active record with this unique identifier already exists",
          );
        }
        throw err;
      }

      await emitOutboxEvents(
        toSave.map((m) => ({
          type: "entity.restored" as const,
          payload: {
            entityType: "faculty",
            entityId: String(m.id),
            tenantId: tenant,
            restoredAt: m.restoredAt ?? nowIso(),
            restoredBy: userId ?? "unknown",
            version: Date.now(),
          },
        })),
      );
      await reconcileFacultyContactsByFacultyIds(
        tenant,
        toSave.map((m) => String(m.id)),
        { actorId: userId },
      );
      for (const member of toSave) {
        await appendCollectionAuditInTx({
          tenant,
          tableName: "faculty",
          recordId: String(member.id),
          action: "faculty.restore",
          summary: `Restored faculty member ${String(member.id)}`,
          realUserId: userId ?? null,
          subjectId: String(member.id),
        });
      }
    }
    return {
      succeeded,
      failed,
      userIds: toSave
        .map((member) => member.userId)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    };
  });

  if (result.succeeded > 0) {
    const tenant = getRequestTenant();
    if (tenant && result.userIds.length > 0) {
      await clearAccountDeletedState(tenant, result.userIds);
    }
    await broadcastCollection("faculty");
  }
  return { succeeded: result.succeeded, failed: result.failed };
}
