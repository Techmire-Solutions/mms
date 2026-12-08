import type { UsersRepository } from "../repository/usersRepository.js";
import { requireTenant } from "@mms/be-core/http";
import { withTenant } from "@mms/db/context";
import { broadcastCollection } from "@mms/be-core/realtime";
import { invalidateTenantRbac } from "../deps.js";
import { HttpDomainError } from "@mms/be-core/http/errors";
import { canManageTargetUser } from "@mms/contracts";
import { recordUserActivityLog } from "./userActivityLogUseCases.js";

export async function restoreUserByIdHelper(
  repo: UsersRepository,
  id: string,
  actorRole?: string,
  actorId = "system",
  ip = "127.0.0.1",
): Promise<boolean> {
  if (!actorRole?.trim()) {
    throw new HttpDomainError(403, "forbidden", "Actor role is required");
  }
  const tenant = requireTenant();
  const existing = await repo.findTenantUserRowById(tenant, id, { includeDeleted: true });
  if (!existing) return false;

  if (!canManageTargetUser(actorRole, existing.role)) {
    throw new HttpDomainError(
      403,
      "forbidden_super_admin_mutation",
      "Cannot restore a Super Admin user account",
    );
  }

  // Restore and its audit row commit together.
  const ok = await withTenant(tenant, async (tx) => {
    const restored = await repo.restoreTenantUserRow(tenant, id, actorId);
    if (restored) {
      await recordUserActivityLog(
        repo,
        tenant,
        actorId,
        "update",
        `Restored user ${existing.name || id}`,
        ip,
        { targetUserId: id, changedFields: ["deletedAt"] },
        tx,
      );
    }
    return restored;
  });
  if (ok) {
    await invalidateTenantRbac(tenant);
    await broadcastCollection("users");
  }
  return ok;
}

export async function verifyUserEmailByIdHelper(
  repo: UsersRepository,
  id: string,
  actorRole?: string,
  actorId = "system",
  ip = "127.0.0.1",
): Promise<boolean> {
  if (!actorRole?.trim()) {
    throw new HttpDomainError(403, "forbidden", "Actor role is required");
  }
  const tenant = requireTenant();
  const existing = await repo.findTenantUserRowById(tenant, id);
  if (!existing) return false;

  if (!canManageTargetUser(actorRole, existing.role)) {
    throw new HttpDomainError(
      403,
      "forbidden_super_admin_mutation",
      "Cannot modify a Super Admin user account",
    );
  }

  // Verification and its audit row commit together.
  const ok = await withTenant(tenant, async (tx) => {
    const verified = await repo.verifyTenantUserEmailRow(tenant, id);
    if (verified) {
      await recordUserActivityLog(
        repo,
        tenant,
        actorId,
        "update",
        `Verified email for user ${existing.name || id}`,
        ip,
        { targetUserId: id, changedFields: ["emailVerifiedAt"] },
        tx,
      );
    }
    return verified;
  });
  if (ok) await broadcastCollection("users");
  return ok;
}
