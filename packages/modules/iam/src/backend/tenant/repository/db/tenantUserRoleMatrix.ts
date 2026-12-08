import { eq, sql } from "drizzle-orm";
import { isPlatformManagedRole, isTemporaryRoleExpired } from "@mms/contracts";
import { withTenantRead } from "@mms/db/context";
import { tenantUsers } from "@mms/db/schema";
import type { TenantUserRoleRow } from "./tenantUserRepositoryHydrate.js";

/**
 * Minimal projection for the tenant RBAC matrix.
 *
 * The matrix only needs id/role/status/deletedAt/mustChangePassword; loading full
 * tenant users pulled `password_hash` and `profile_json` for every member on
 * the cold (cache-miss) auth path.
 */
export async function listTenantUserRoleRows(
  workspaceSubdomain: string,
): Promise<TenantUserRoleRow[]> {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  const now = Date.now();
  return withTenantRead(subdomain, async (tx) => {
    const rows = await tx
      .select({
        id: tenantUsers.id,
        role: tenantUsers.role,
        status: sql<string>`lower(trim(coalesce(${tenantUsers.profileJson}->>'status', 'active')))`,
        deletedAt: tenantUsers.deletedAt,
        mustChangePassword: tenantUsers.mustChangePassword,
        roleExpiry: sql<string | null>`${tenantUsers.profileJson}->>'roleExpiry'`,
        rolePriorRole: sql<string | null>`${tenantUsers.profileJson}->>'rolePriorRole'`,
      })
      .from(tenantUsers)
      .where(eq(tenantUsers.workspaceSubdomain, subdomain));
    // The matrix is the request-time authority, so a temporary role whose expiry
    // has passed must already be applied here — not on the next sweep tick.
    return rows.map((row) => resolveExpiredRoleRow(row, now));
  });
}

/** A matrix row plus the temporary-role columns the expiry resolution needs. */
interface MatrixRowInput {
  id: string;
  role: string | null;
  status: string | null;
  deletedAt: Date | string | null;
  mustChangePassword: boolean;
  roleExpiry: string | null;
  rolePriorRole: string | null;
}

/**
 * Applies a due temporary-role expiry to a matrix row.
 *
 * Same rule as the sweep: fall back to the recorded prior role, otherwise
 * suspend. A platform-managed prior role is never restored.
 */
function resolveExpiredRoleRow(row: MatrixRowInput, nowMs: number): TenantUserRoleRow {
  const base: TenantUserRoleRow = {
    id: row.id,
    role: row.role ?? "user",
    status: typeof row.status === "string" && row.status ? row.status : "active",
    deletedAt:
      row.deletedAt instanceof Date
        ? row.deletedAt.toISOString()
        : typeof row.deletedAt === "string"
          ? row.deletedAt
          : null,
    mustChangePassword: Boolean(row.mustChangePassword),
    roleExpiry: row.roleExpiry,
    rolePriorRole: row.rolePriorRole,
  };
  if (!isTemporaryRoleExpired(row.roleExpiry, new Date(nowMs))) return base;
  const priorRole =
    typeof row.rolePriorRole === "string" &&
    row.rolePriorRole.trim() &&
    !isPlatformManagedRole(row.rolePriorRole)
      ? row.rolePriorRole.trim()
      : null;
  // The markers stay on the row: the matrix re-applies this rule on every read.
  return priorRole ? { ...base, role: priorRole } : { ...base, status: "suspended" };
}
