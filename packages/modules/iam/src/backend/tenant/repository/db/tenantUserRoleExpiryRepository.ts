import { and, eq, isNull, sql } from "drizzle-orm";
import { withGlobalTenant, withTenantRead } from "@mms/db/context";
import { tenantUsers } from "@mms/db/schema";

/** A user whose temporary-role expiry is due, with the stored role metadata. */
export interface DueRoleExpiryUser {
  id: string;
  role: string;
  /** ISO instant the temporary role ends. */
  roleExpiry: string;
  /** Role to fall back to; absent means the account is suspended at expiry. */
  rolePriorRole: string | null;
}

const STORED_ROLE_EXPIRY_PATTERN = "^\\d{4}-\\d{2}-\\d{2}T[0-9:.]+Z$";

/**
 * Users in one workspace whose temporary-role expiry has passed.
 *
 * The SQL guards the `timestamptz` cast with a `CASE` so a legacy/corrupted
 * `profile_json.roleExpiry` can never abort the sweep that protects the whole
 * tenant (PostgreSQL may otherwise evaluate the cast before the regex).
 */
export async function listTenantUsersDueRoleExpiry(
  workspaceSubdomain: string,
  now: Date = new Date(),
): Promise<DueRoleExpiryUser[]> {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  if (!subdomain) return [];
  const expiry = sql<string | null>`${tenantUsers.profileJson}->>'roleExpiry'`;
  const isDue = sql<boolean>`CASE
    WHEN ${expiry} ~ ${STORED_ROLE_EXPIRY_PATTERN}
    THEN (${expiry})::timestamptz <= ${now.toISOString()}::timestamptz
    ELSE false
  END`;

  return withTenantRead(subdomain, async (tx) => {
    const rows = await tx
      .select({ id: tenantUsers.id, role: tenantUsers.role, profileJson: tenantUsers.profileJson })
      .from(tenantUsers)
      .where(
        and(eq(tenantUsers.workspaceSubdomain, subdomain), isNull(tenantUsers.deletedAt), isDue),
      );

    return rows.flatMap((row) => {
      const profile = (row.profileJson ?? {}) as Record<string, unknown>;
      const roleExpiry = profile.roleExpiry;
      if (typeof roleExpiry !== "string" || !roleExpiry.trim()) return [];
      const priorRole =
        typeof profile.rolePriorRole === "string" && profile.rolePriorRole.trim()
          ? profile.rolePriorRole.trim()
          : null;
      return [{ id: row.id, role: row.role, roleExpiry, rolePriorRole: priorRole }];
    });
  });
}

/**
 * Workspaces with at least one live user whose temporary-role expiry has passed.
 *
 * A cross-tenant maintenance read (the expiry sweep runs without a request
 * tenant), so it deliberately uses the global scope — the caller then re-enters
 * each workspace individually to apply the change.
 */
export async function listWorkspacesWithDueRoleExpiry(now: Date = new Date()): Promise<string[]> {
  const expiry = sql<string | null>`${tenantUsers.profileJson}->>'roleExpiry'`;
  const isDue = sql<boolean>`CASE
    WHEN ${expiry} ~ ${STORED_ROLE_EXPIRY_PATTERN}
    THEN (${expiry})::timestamptz <= ${now.toISOString()}::timestamptz
    ELSE false
  END`;

  return withGlobalTenant(async (tx) => {
    const rows = await tx
      .selectDistinct({ tenant: tenantUsers.workspaceSubdomain })
      .from(tenantUsers)
      .where(and(isNull(tenantUsers.deletedAt), isDue));
    return rows.map((row) => row.tenant);
  });
}
