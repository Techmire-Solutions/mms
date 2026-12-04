/**
 * @file attachTenantRoleCatalog.ts
 * @description Attaches the workspace role catalog to an authenticated user.
 *
 * System roles use the built-in map and skip the lookup entirely. Custom and
 * faculty composite roles need the tenant catalog, which is cached per tenant.
 */
import { isSuperAdminRole, isSystemRole, normalizeRoleSlug, type User } from "@mms/contracts";

export async function attachTenantRoleCatalog(user: User, tenant: string): Promise<void> {
  if (!user.role) return;
  const normalized = normalizeRoleSlug(user.role);
  if (isSystemRole(normalized) || isSuperAdminRole(normalized)) return;

  const [{ getTenantRoleCatalog }, { setUserRoleCatalog }] = await Promise.all([
    import("./tenantRoleCatalog.js"),
    import("./userPermissionContext.js"),
  ]);
  setUserRoleCatalog(user, await getTenantRoleCatalog(tenant));
}
