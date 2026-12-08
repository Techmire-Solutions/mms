import { isPlatformManagedRole } from "@mms/contracts";
import { HttpDomainError } from "@mms/be-core/http/errors";
import { revokeAllUserSessions, revokeUserSessionKeys } from "@mms/be-core/auth/sessionRevocation";
import { broadcastTenantUpdate } from "@mms/be-core/realtime";
import { deleteRefreshTokensForUser, invalidateTenantRbac } from "../deps.js";
import type { UsersRepository } from "../repository/usersRepository.js";
import { recordUserActivityLog } from "./userActivityLogUseCases.js";
import { TEMPORARY_ROLE_PROFILE_KEYS } from "../lib/temporaryRole.js";

/** Outcome of one tenant's temporary-role expiry sweep. */
export interface TemporaryRoleExpiryResult {
  /** Accounts whose temporary role ended. */
  expired: number;
  /** Accounts suspended because no fallback role was recorded. */
  suspended: number;
  /** Accounts returned to a recorded prior role. */
  reverted: number;
}

function clearedTemporaryRoleMarkers(status: "active" | "suspended"): Record<string, unknown> {
  return {
    ...Object.fromEntries(TEMPORARY_ROLE_PROFILE_KEYS.map((key) => [key, null])),
    status,
  };
}

/**
 * Applies due temporary-role expiries for one workspace.
 *
 * A temporary role ends exactly once: the account either returns to the role
 * recorded when the temporary grant was issued, or — for an account created with
 * a temporary role and therefore no prior role — is suspended. Either way the
 * live sessions are revoked and the RBAC matrix is invalidated, so the role
 * cannot survive in a cached token or on another node.
 */
export async function expireTemporaryRolesForTenant(
  repo: UsersRepository,
  tenant: string,
  options: { now?: Date; actorId?: string } = {},
): Promise<TemporaryRoleExpiryResult> {
  const cleanTenant = tenant.trim().toLowerCase();
  if (!cleanTenant) {
    throw new HttpDomainError(400, "tenant_context_required", "Tenant context required");
  }
  const now = options.now ?? new Date();
  const actorId = options.actorId ?? "system";

  const due = await repo.listTenantUsersDueRoleExpiry(cleanTenant, now);
  const result: TemporaryRoleExpiryResult = { expired: 0, suspended: 0, reverted: 0 };

  for (const user of due) {
    const priorRole =
      user.rolePriorRole && !isPlatformManagedRole(user.rolePriorRole) ? user.rolePriorRole : null;
    const update = await repo.updateTenantUserRowById(
      cleanTenant,
      user.id,
      priorRole
        ? { role: priorRole, profilePatch: clearedTemporaryRoleMarkers("active") }
        : { profilePatch: clearedTemporaryRoleMarkers("suspended") },
    );
    if (update.status !== "updated") continue;

    await revokeAllUserSessions(user.id);
    await revokeUserSessionKeys(user.id);
    await deleteRefreshTokensForUser(user.id);

    result.expired += 1;
    if (priorRole) result.reverted += 1;
    else result.suspended += 1;

    await recordUserActivityLog(
      repo,
      cleanTenant,
      actorId,
      "update",
      priorRole
        ? `Temporary role expired for user ${user.id}; restored role ${priorRole}`
        : `Temporary role expired for user ${user.id}; account suspended`,
      "system",
      {
        targetUserId: user.id,
        changedFields: priorRole ? ["role", "roleExpiry"] : ["status", "roleExpiry"],
      },
    );
  }

  if (result.expired > 0) {
    await invalidateTenantRbac(cleanTenant);
    broadcastTenantUpdate(cleanTenant, "collection", "users");
  }

  return result;
}
