/** Tenant RBAC collection/object permission maps and can* helpers. */
export * from "../lib/rbacPermissionMaps.js";
export * from "../lib/rbacCanHelpers.js";

import { getOrSetMultiTier, invalidateMultiTierCache } from "@mms/be-core/cache";
import { isPlatformManagedRole, isTemporaryRoleExpired } from "@mms/contracts";

export interface TenantRoleEntry {
  role: string;
  status?: string;
  deletedAt: string | null;
  mustChangePassword?: boolean;
}

export interface TenantRoleMatrix {
  [userId: string]: TenantRoleEntry;
}

/** A cached matrix row plus the markers needed to re-apply a temporary-role expiry. */
interface CachedRoleRow extends TenantRoleEntry {
  roleExpiry?: string | null;
  rolePriorRole?: string | null;
}

/**
 * Applies due temporary-role expiries to a cached row.
 *
 * The expiry is a function of wall-clock time, not of a write, so it cannot be
 * cached: a 1h-cached role must still be withdrawn the moment it lapses.
 */
function applyTemporaryRoleExpiry(row: CachedRoleRow, now: Date): TenantRoleEntry {
  if (!isTemporaryRoleExpired(row.roleExpiry, now)) {
    const { roleExpiry: _roleExpiry, rolePriorRole: _prior, ...rest } = row;
    return rest;
  }
  const priorRole =
    typeof row.rolePriorRole === "string" &&
    row.rolePriorRole.trim() &&
    !isPlatformManagedRole(row.rolePriorRole)
      ? row.rolePriorRole.trim()
      : null;
  const { roleExpiry: _roleExpiry, rolePriorRole: _prior, ...rest } = row;
  return priorRole ? { ...rest, role: priorRole } : { ...rest, status: "suspended" };
}

/**
 * Loads and caches the entire tenant role matrix.
 * Used for ultra-fast L1/L2 evaluation of user status and role assignments without hitting the DB.
 */
export async function getTenantRoleMatrix(tenantId: string): Promise<TenantRoleMatrix> {
  const normalizedTenant = tenantId.trim().toLowerCase();
  const cached = await getOrSetMultiTier<Record<string, CachedRoleRow>>(
    normalizedTenant,
    "rbac",
    "matrix",
    async () => {
      const { listTenantUserRoleRows } = await import("@mms/mod-iam/backend/tenant/repository");
      const users = await listTenantUserRoleRows(normalizedTenant);
      const rows: Record<string, CachedRoleRow> = {};
      for (const u of users) {
        // The expiry markers are cached with the role and re-evaluated against the
        // wall clock on every read, so they can never outlive the expiry instant.
        rows[u.id] = {
          role: u.role,
          status: u.status,
          deletedAt: u.deletedAt,
          mustChangePassword: u.mustChangePassword,
          roleExpiry: u.roleExpiry,
          rolePriorRole: u.rolePriorRole,
        };
      }
      return rows;
    },
    { ttlSeconds: 3600 },
  );

  const now = new Date();
  const matrix: TenantRoleMatrix = {};
  for (const [id, row] of Object.entries(cached)) {
    matrix[id] = applyTemporaryRoleExpiry(row, now);
  }
  return matrix;
}

/**
 * Invalidates every cached RBAC entry for a tenant: the role matrix and the
 * tenant role catalog. Called when a user's role is updated or soft-deleted,
 * and when the workspace role catalog is edited.
 */
export async function invalidateTenantRbac(tenantId: string): Promise<void> {
  const normalizedTenant = tenantId.trim().toLowerCase();
  if (!normalizedTenant) return;
  // Evict explicit keys via direct DEL in addition to domain-wide pattern eviction
  // so environments without Redis SCAN never retain a stale 1-hour role matrix.
  await invalidateMultiTierCache({ tenantId: normalizedTenant, domain: "rbac" });
  await invalidateMultiTierCache({ tenantId: normalizedTenant, domain: "rbac", key: "matrix" });
  await invalidateMultiTierCache({ tenantId: normalizedTenant, domain: "rbac", key: "catalog" });
}
