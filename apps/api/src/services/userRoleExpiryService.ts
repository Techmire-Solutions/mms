import { logger } from "@mms/be-core/logger";
import {
  expireTemporaryRolesForTenant,
  type TemporaryRoleExpiryResult,
} from "@mms/mod-iam/backend/tenant/use-cases";
import {
  listWorkspacesWithDueRoleExpiry,
  usersRepository,
} from "@mms/mod-iam/backend/tenant/repository";

/** Outcome of one pass over every workspace with a due temporary role. */
export interface TemporaryRoleSweepResult {
  tenants: number;
  expired: number;
  suspended: number;
  reverted: number;
}

/** Workspaces that have at least one live user whose temporary role has expired. */
export const listTenantsWithDueTemporaryRoles = listWorkspacesWithDueRoleExpiry;

export interface TemporaryRoleSweepOptions {
  now?: Date;
  /** Injection seam for tests; defaults to the cross-tenant due-expiry query. */
  listTenants?: (now: Date) => Promise<string[]>;
  /** Injection seam for tests; defaults to the module use-case + Drizzle repository. */
  expireTenant?: (tenant: string, now: Date) => Promise<TemporaryRoleExpiryResult>;
}

/**
 * Withdraws every temporary workspace role whose expiry has passed.
 *
 * Runs on a short interval because the role also lives in a 15-minute access
 * token: each affected account has its sessions revoked and the tenant RBAC
 * matrix invalidated, so the demotion takes effect on the next request.
 */
export async function expireTemporaryUserRoles(
  options: TemporaryRoleSweepOptions = {},
): Promise<TemporaryRoleSweepResult> {
  const now = options.now ?? new Date();
  const listTenants = options.listTenants ?? listTenantsWithDueTemporaryRoles;
  const expireTenant =
    options.expireTenant ??
    ((tenant: string, at: Date) =>
      expireTemporaryRolesForTenant(usersRepository, tenant, { now: at }));

  const tenants = await listTenants(now);
  const failures: Array<{ tenant: string; error: unknown }> = [];
  const result: TemporaryRoleSweepResult = { tenants: 0, expired: 0, suspended: 0, reverted: 0 };

  for (const tenant of tenants) {
    try {
      const tenantResult = await expireTenant(tenant, now);
      if (tenantResult.expired === 0) continue;
      result.tenants += 1;
      result.expired += tenantResult.expired;
      result.suspended += tenantResult.suspended;
      result.reverted += tenantResult.reverted;
    } catch (error) {
      // One workspace's failure must not stop the sweep for every other tenant.
      failures.push({ tenant, error });
    }
  }
  if (failures.length > 0) {
    logger.warn({ failures: failures.map((f) => f.tenant) }, "temporary role expiry failed");
  }

  return result;
}
