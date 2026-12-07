/**
 * @file facultySoftDeleteUseCases.ts
 * @description Soft-delete faculty members (single + bulk) with subordinate guards.
 */
import { dedupeTrimmedIds, type Faculty } from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import { runInTransaction } from "@mms/db/client";
import { broadcastCollection } from "@mms/be-core/realtime";
import type { FacultyRepository } from "../repository/facultyRepository.js";
import { facultyRepository } from "../repository/facultyRepositoryAdapter.js";
import { nowIso } from "@mms/db/soft-delete";
import { restoreFacultyById, bulkRestoreFaculty } from "./facultyRestoreUseCases.js";
import { cascadeFacultySoftDeleteSideEffects } from "./facultySoftDeleteCascade.js";
import { reconcileFacultyContactsByFacultyIds } from "../deps.js";
import { appendCollectionAuditInTx } from "@mms/be-core/audit/collection-audit";
import { clearAccountDeletedState } from "@mms/be-core/auth";
import {
  guardBulkSubordinatesOnDelete,
  guardSubordinatesOnDelete,
  SubordinateReassignmentError,
  SubordinateReassignmentUnavailableError,
} from "./facultySoftDeleteGuards.js";

export { restoreFacultyById, bulkRestoreFaculty };
export { SubordinateReassignmentError, SubordinateReassignmentUnavailableError };

export async function softDeleteFacultyById(
  id: string,
  deletedBy: string,
  deletionReason?: string,
  repo: FacultyRepository = facultyRepository,
  reassignSubordinatesTo?: string,
): Promise<boolean> {
  const result = await runInTransaction(async () => {
    const tenant = getRequestTenant();
    if (!tenant) return { succeeded: 0, failed: 1, userIds: [] as string[] };

    await repo.guardAssignmentDependents(tenant, [id]);
    await guardSubordinatesOnDelete(tenant, id, reassignSubordinatesTo, repo);

    const now = nowIso();
    const trimmedReason = deletionReason?.trim();
    const existingFaculty = await repo.findByIds(tenant, [id]);
    const existing = existingFaculty[0];
    const toSave: Faculty[] = [];
    if (existing && !existing.deletedAt) {
      toSave.push({
        ...existing,
        deletedAt: now,
        deletedBy,
        deletionReason: trimmedReason || undefined,
      });
    }

    if (toSave.length === 0) return { succeeded: 0, failed: 1, userIds: [] as string[] };
    await repo.bulkSave(tenant, toSave, { syncRole: false });
    await cascadeFacultySoftDeleteSideEffects(tenant, toSave, deletedBy, trimmedReason, now);
    await reconcileFacultyContactsByFacultyIds(
      tenant,
      toSave.map((f) => String(f.id)),
      {
        actorId: deletedBy,
      },
    );
    // Per-record audit commits with the archive (mms-data-layer §5.4).
    await appendCollectionAuditInTx({
      tenant,
      tableName: "faculty",
      recordId: String(toSave[0].id),
      action: "faculty.soft_delete",
      summary: `Soft-deleted faculty member ${String(toSave[0].id)}${trimmedReason ? ` — ${trimmedReason}` : ""}`,
      realUserId: deletedBy,
      subjectId: String(toSave[0].id),
    });
    return {
      succeeded: 1,
      failed: 0,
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
  return result.succeeded === 1;
}

export async function bulkSoftDeleteFaculty(
  ids: string[],
  deletedBy: string,
  deletionReason?: string,
  repo: FacultyRepository = facultyRepository,
): Promise<{ succeeded: number; failed: number }> {
  const uniqueIds = dedupeTrimmedIds(ids);
  if (uniqueIds.length === 0) return { succeeded: 0, failed: 0 };
  const tenant = getRequestTenant();

  const result = await runInTransaction(async () => {
    if (!tenant) return { succeeded: 0, failed: uniqueIds.length, userIds: [] as string[] };

    await repo.guardAssignmentDependents(tenant, uniqueIds);
    await guardBulkSubordinatesOnDelete(tenant, uniqueIds, repo);

    let succeeded = 0;
    let failed = 0;
    const now = nowIso();
    const trimmedReason = deletionReason?.trim();
    const toSave: Faculty[] = [];
    const existingFaculty = await repo.findByIds(tenant, uniqueIds);
    const existingMap = new Map(existingFaculty.map((f) => [String(f.id), f]));

    for (const id of uniqueIds) {
      const existing = existingMap.get(id);
      if (existing && !existing.deletedAt) {
        toSave.push({
          ...existing,
          deletedAt: now,
          deletedBy,
          deletionReason: trimmedReason || undefined,
        });
        succeeded += 1;
      } else {
        failed += 1;
      }
    }

    if (toSave.length > 0) {
      await repo.bulkSave(tenant, toSave, { syncRole: false });
      await cascadeFacultySoftDeleteSideEffects(tenant, toSave, deletedBy, trimmedReason, now);
      await reconcileFacultyContactsByFacultyIds(
        tenant,
        toSave.map((f) => String(f.id)),
        {
          actorId: deletedBy,
        },
      );
      // Per-record audit rows commit with the archive (mms-data-layer §5.4).
      for (const member of toSave) {
        await appendCollectionAuditInTx({
          tenant,
          tableName: "faculty",
          recordId: String(member.id),
          action: "faculty.soft_delete",
          summary: `Soft-deleted faculty member ${String(member.id)}${trimmedReason ? ` — ${trimmedReason}` : ""}`,
          realUserId: deletedBy,
          subjectId: String(member.id),
        });
      }
    }
    return { succeeded, failed };
  });

  if (result.succeeded > 0) await broadcastCollection("faculty");
  return result;
}
