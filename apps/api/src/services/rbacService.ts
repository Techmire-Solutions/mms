/** Tenant RBAC collection/object permission maps and can* helpers. */
export * from "../lib/rbacPermissionMaps.js";
export * from "../lib/rbacCanHelpers.js";

import { getOrSetMultiTier, invalidateMultiTierCache } from "@mms/be-core/cache";

export interface TenantRoleMatrix {
  [userId: string]: {
    role: string;
    status?: string;
    deletedAt: string | null;
    mustChangePassword?: boolean;
  };
}

/**
 * Loads and caches the entire tenant role matrix.
 * Used for ultra-fast L1/L2 evaluation of user status and role assignments without hitting the DB.
 */
export async function getTenantRoleMatrix(tenantId: string): Promise<TenantRoleMatrix> {
  const normalizedTenant = tenantId.trim().toLowerCase();
  return getOrSetMultiTier(
    normalizedTenant,
    "rbac",
    "matrix",
    async () => {
      const { listTenantUserRoleRows } = await import("@mms/mod-iam/backend/tenant/repository");
      const users = await listTenantUserRoleRows(normalizedTenant);
      const matrix: TenantRoleMatrix = {};
      for (const u of users) {
        matrix[u.id] = {
          role: u.role,
          status: u.status,
          deletedAt: u.deletedAt,
          mustChangePassword: u.mustChangePassword,
        };
      }
      return matrix;
    },
    { ttlSeconds: 3600 },
  );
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
