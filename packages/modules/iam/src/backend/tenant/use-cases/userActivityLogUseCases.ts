import { randomBytes } from "node:crypto";
import type { UsersRepository } from "../repository/usersRepository.js";
import { getRequestTenant, requireTenant } from "@mms/be-core/http";
import { withTenant, type TenantTransaction } from "@mms/db/context";
import { runAfterCommit } from "@mms/db/client";
import { defineTenantBulkCollectionService } from "@mms/be-core/data";
import { broadcastCollection } from "@mms/be-core/realtime";
import { recordModernAuditEvent, mapActionStringToAuditType } from "@mms/be-core/audit";
import {
  type ActivityLog,
  activityLogListSchema,
  activityLogRecordSchema,
  dedupeTrimmedIds,
} from "@mms/contracts";

export interface UserActivityAuditOptions {
  targetUserId?: string;
  changedFields?: string[];
}

/**
 * Records a user activity row and its tamper-evident audit event.
 *
 * Pass the mutation's `tx` so both rows enlist in the same transaction as the
 * change they describe: a crash between the change and its audit trail must roll
 * the change back rather than leave a privilege-affecting write unlogged.
 */
export async function recordUserActivityLog(
  repo: UsersRepository,
  tenant: string,
  userId: string,
  action: ActivityLog["action"],
  detail: string,
  ip = "127.0.0.1",
  auditOptions?: UserActivityAuditOptions,
  tx?: TenantTransaction,
): Promise<void> {
  const log: ActivityLog = {
    id: `log_${randomBytes(8).toString("hex")}`,
    userId,
    action,
    module: "users",
    detail,
    ts: new Date().toISOString(),
    ip,
  };
  const targetRecordId = auditOptions?.targetUserId ?? userId;
  const sanitizedState: Record<string, unknown> = {
    action,
    module: "users",
    ...(auditOptions?.targetUserId ? { targetUserId: auditOptions.targetUserId } : {}),
    ...(auditOptions?.changedFields?.length ? { changedFields: auditOptions.changedFields } : {}),
  };
  // Target `tenant_users` + target subjectId (never actorId or raw PII).
  const write = async (transaction: TenantTransaction): Promise<void> => {
    await repo.bulkSaveActivityLogs(tenant, [log]);
    await recordModernAuditEvent(transaction, {
      workspaceSubdomain: tenant,
      tableName: "tenant_users",
      recordId: targetRecordId,
      actionType: mapActionStringToAuditType(action),
      realUserId: userId,
      subjectId: targetRecordId,
      ipAddress: ip,
      newState: sanitizedState,
    });
  };

  if (tx) await write(tx);
  else await withTenant(tenant, write);
  // Deferred until the owning transaction commits so clients never refetch a
  // state the database refused to store.
  runAfterCommit(() => broadcastCollection("user_activity_logs"));
}

export function createUserActivityLogService(repo: UsersRepository) {
  const logService = defineTenantBulkCollectionService<ActivityLog>(
    {
      listByWorkspace: repo.listActivityLogsByWorkspace,
      replaceForWorkspace: repo.replaceActivityLogsForWorkspace,
    },
    activityLogListSchema,
    "user_activity_logs",
  );

  return {
    loadLogs: logService.load,

    loadLogById: async (id: string): Promise<ActivityLog | null> => {
      const tenant = getRequestTenant();
      const cleanId = id?.trim();
      if (!tenant || !cleanId) return null;
      return repo.findActivityLogById(tenant, cleanId);
    },

    loadLogsByIds: async (ids: string[]): Promise<ActivityLog[]> => {
      const tenant = getRequestTenant();
      if (!tenant) return [];
      const cleanIds = dedupeTrimmedIds(ids);
      if (cleanIds.length === 0) return [];
      return repo.findActivityLogsByIds(tenant, cleanIds);
    },

    saveLog: async (record: ActivityLog): Promise<void> => {
      const tenant = getRequestTenant();
      if (!tenant) return;
      const parsed = activityLogRecordSchema.parse(record);
      await repo.saveActivityLog(tenant, parsed);
      await broadcastCollection("user_activity_logs");
    },

    upsertLogs: async (records: ActivityLog[]): Promise<ActivityLog[]> => {
      const tenant = requireTenant();
      const parsed = activityLogListSchema.parse(records);
      await repo.bulkSaveActivityLogs(tenant, parsed);
      await broadcastCollection("user_activity_logs");
      return parsed;
    },
  };
}
