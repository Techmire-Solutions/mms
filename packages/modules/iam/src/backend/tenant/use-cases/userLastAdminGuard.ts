import { and, eq, isNull, sql } from "drizzle-orm";
import { withTenant, type TenantTransaction } from "@mms/db/context";
import { tenantUsers } from "@mms/db/schema";
import { HttpDomainError } from "@mms/be-core/http/errors";
import { getRawUsers } from "../deps.js";
import { isAdminRole, isSuperAdminRole } from "@mms/contracts";

/** Whether a user is an active administrator (role + non-deleted active status). */
export function isActiveAdmin(user: { role?: unknown; status?: unknown }): boolean {
  const role = typeof user.role === "string" ? user.role : "";
  const status = typeof user.status === "string" && user.status ? user.status : "active";
  return (isAdminRole(role) || isSuperAdminRole(role)) && status === "active";
}

function isLiveDbTransaction(tx: unknown): tx is TenantTransaction {
  return Boolean(
    tx &&
    typeof (tx as { execute?: unknown }).execute === "function" &&
    typeof (tx as { select?: unknown }).select === "function",
  );
}

/**
 * Acquires the workspace-admin advisory lock inside `tx` and returns the
 * current non-deleted active admin count. Matches the lock key used by
 * `createWorkspaceAdminUser` so admin creations, deletions, and demotions serialize.
 */
export async function lockAndCountActiveAdmins(
  tx: TenantTransaction | undefined,
  tenant?: string,
  fallbackCount?: number,
): Promise<number> {
  if (tenant && isLiveDbTransaction(tx)) {
    const normalized = tenant.trim().toLowerCase();
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${normalized}), hashtext('workspace-admin-role'))`,
    );
    const rows = await tx
      .select({ role: tenantUsers.role, profileJson: tenantUsers.profileJson })
      .from(tenantUsers)
      .where(and(eq(tenantUsers.workspaceSubdomain, normalized), isNull(tenantUsers.deletedAt)));
    return rows.filter((u) =>
      isActiveAdmin({
        role: u.role,
        status: (u.profileJson as Record<string, unknown> | null)?.status,
      }),
    ).length;
  }
  if (fallbackCount !== undefined) return fallbackCount;
  return (await getRawUsers()).filter((u) => isActiveAdmin(u)).length;
}

/**
 * Throws when `existing` is the tenant's last active administrator, so a delete,
 * demote or deactivate cannot strand the workspace with no admin who can sign in.
 * Pass `{ tx, tenant }` inside `withTenant` so the advisory lock is held until commit.
 */
export async function assertNotLastActiveAdmin(
  existing: { role?: unknown; status?: unknown },
  type: "last_admin_delete" | "last_admin_mutation",
  options?: { tx?: TenantTransaction; tenant?: string },
): Promise<void> {
  if (!isActiveAdmin(existing)) return;
  const runCheck = async (tx?: TenantTransaction) => {
    const activeAdmins = await lockAndCountActiveAdmins(tx, options?.tenant);
    if (activeAdmins <= 1) {
      throw new HttpDomainError(
        403,
        type,
        type === "last_admin_delete"
          ? "Cannot delete the last active administrator"
          : "Cannot demote or deactivate the last active administrator",
      );
    }
  };
  if (options?.tx || !options?.tenant) {
    await runCheck(options?.tx);
    return;
  }
  await withTenant(options.tenant, async (tx) => {
    await runCheck(tx);
  });
}
