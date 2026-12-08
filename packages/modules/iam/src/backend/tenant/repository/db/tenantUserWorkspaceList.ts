import { and, eq, isNull, sql } from "drizzle-orm";
import { withTenantRead } from "@mms/db/context";
import { tenantUsers } from "@mms/db/schema";
import { enableIncludeDeleted } from "@mms/db/soft-delete";
import {
  rowToTenantUser,
  tenantUserColumns,
  type TenantUserRow,
} from "./tenantUserRepositoryHydrate.js";

/** Hard ceiling for whole-workspace reads; exceeding it must fail loudly, never truncate. */
export const MAX_WORKSPACE_USER_ROWS = 5000;

/**
 * Whole-workspace user read used by the legacy list/save helpers.
 *
 * Exceeding {@link MAX_WORKSPACE_USER_ROWS} throws instead of truncating: a
 * silently short list would make an administrator believe a bulk action covered
 * every account (and the callers here are whole-table writes/reads, not pages).
 */
export async function listTenantUsersByWorkspace(
  workspaceSubdomain: string,
  options?: { includeDeleted?: boolean; limit?: number; offset?: number },
): Promise<TenantUserRow[]> {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  const includeDeleted = options?.includeDeleted === true;
  const limit = Math.min(
    Math.max(options?.limit ?? MAX_WORKSPACE_USER_ROWS, 1),
    MAX_WORKSPACE_USER_ROWS,
  );
  const offset = Math.max(options?.offset ?? 0, 0);
  const rows = await withTenantRead(subdomain, async (tx) => {
    if (includeDeleted) await enableIncludeDeleted(tx);
    return (
      tx
        .select(tenantUserColumns)
        .from(tenantUsers)
        .where(
          includeDeleted
            ? and(
                eq(tenantUsers.workspaceSubdomain, subdomain),
                sql`${tenantUsers.deletedAt} is not null`,
              )
            : and(eq(tenantUsers.workspaceSubdomain, subdomain), isNull(tenantUsers.deletedAt)),
        )
        // One extra row proves the list is complete.
        .limit(limit + 1)
        .offset(offset)
    );
  });
  if (rows.length > limit) {
    const err = new Error(
      `This workspace has more than ${MAX_WORKSPACE_USER_ROWS} users; ` +
        "use the paginated users list instead of a whole-workspace read.",
    ) as Error & { statusCode?: number; type?: string };
    err.statusCode = 500;
    err.type = "workspace_user_list_truncated";
    throw err;
  }
  return rows.map(rowToTenantUser);
}

/** Every workspace row, active and soft-deleted — backup snapshots and restore merges. */
export async function listAllTenantUsersByWorkspace(
  workspaceSubdomain: string,
): Promise<TenantUserRow[]> {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  return withTenantRead(subdomain, async (tx) => {
    await enableIncludeDeleted(tx);
    const rows = await tx
      .select(tenantUserColumns)
      .from(tenantUsers)
      .where(eq(tenantUsers.workspaceSubdomain, subdomain));
    return rows.map(rowToTenantUser);
  });
}
