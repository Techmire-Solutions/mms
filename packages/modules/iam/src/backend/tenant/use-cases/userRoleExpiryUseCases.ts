import { isPlatformManagedRole } from "@mms/contracts";
import { HttpDomainError } from "@mms/be-core/http/errors";
import { revokeAllUserSessions, revokeUserSessionKeys } from "@mms/be-core/auth/sessionRevocation";
import { broadcastTenantUpdate } from "@mms/be-core/realtime";
import { deleteRefreshTokensForUser, invalidateTenantRbac } from "../deps.js";
import type { UsersRepository } from "../repository/usersRepository.js";
import { recordUserActivityLog } from "./userActivityLogUseCases.js";
import { isActiveAdmin } from "./userLastAdminGuard.js";

/** Outcome of one tenant's temporary-role expiry sweep. */
export interface TemporaryRoleExpiryResult {
  /** Accounts whose temporary role ended. */
  expired: number;
  /** Accounts suspended because no fallback role was recorded. */
  suspended: number;
  /** Accounts returned to a recorded prior role. */
  reverted: number;
}

/** Minimum role a workspace keeps when its only admin's temporary role lapses. */
const RETAINED_ADMIN_ROLE = "admin";

/** Rows a single sweep reads to count live admins. */
const ADMIN_COUNT_PAGE_LIMIT = 5000;

/**
 * Applies due temporary-role expiries for one workspace.
 *
 * A temporary role ends exactly once: the account either returns to the role
 * recorded when the temporary grant was issued, or — for an account created with
 * a temporary role and therefore no prior role — is suspended. Each withdrawal is
 * an atomic claim (see {@link UsersRepository.claimExpiredTemporaryRole}), so two
 * instances sweeping together cannot both apply — or both audit — the same expiry.
 * Live sessions are revoked and the RBAC matrix invalidated, so the role cannot
 * survive in a cached token or on another node.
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
  if (due.length === 0) return result;

  // Same rule as every other demotion: the workspace keeps one active admin.
  // Counted from live rows (deleted/suspended/invited accounts excluded).
  const liveRows = await repo.listTenantUsersPage(cleanTenant, { limit: ADMIN_COUNT_PAGE_LIMIT });
  let liveActiveAdmins = liveRows.rows.filter((row) => isActiveAdmin(row)).length;

  for (const user of due) {
    const isActiveAdminNow = isActiveAdmin({ role: user.role, status: "active" });
    // The only active admin never loses access: it expires into the admin role.
    const retainAdmin = isActiveAdminNow && liveActiveAdmins <= 1;
    const priorRole = retainAdmin
      ? RETAINED_ADMIN_ROLE
      : user.rolePriorRole && !isPlatformManagedRole(user.rolePriorRole)
        ? user.rolePriorRole
        : null;

    const claimed = await repo.claimExpiredTemporaryRole(cleanTenant, user.id, { now, priorRole });
    // `null` means another worker already applied (and audited) this expiry.
    if (!claimed) continue;
    // A retained admin is still an active admin after the claim.
    if (!retainAdmin) liveActiveAdmins -= 1;

    await revokeAllUserSessions(user.id);
    await revokeUserSessionKeys(user.id);
    await deleteRefreshTokensForUser(user.id);

    result.expired += 1;
    if (claimed.applied === "reverted") result.reverted += 1;
    else result.suspended += 1;

    await recordUserActivityLog(
      repo,
      cleanTenant,
      actorId,
      "update",
      claimed.applied === "reverted"
        ? `Temporary role expired for user ${user.id}; restored role ${priorRole}`
        : `Temporary role expired for user ${user.id}; account suspended`,
      "system",
      {
        targetUserId: user.id,
        changedFields:
          claimed.applied === "reverted" ? ["role", "roleExpiry"] : ["status", "roleExpiry"],
      },
    );
  }

  if (result.expired > 0) {
    await invalidateTenantRbac(cleanTenant);
    broadcastTenantUpdate(cleanTenant, "collection", "users");
  }

  return result;
}
