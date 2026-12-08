import { and, eq, isNull, or, sql } from "drizzle-orm";
import { applyTitleCaseRecursive } from "@mms/contracts";
import { withTenant, withTenantRead } from "@mms/db/context";
import { enableIncludeDeleted } from "@mms/db/soft-delete";
import { tenantUsers } from "@mms/db/schema";
import { invalidateMultiTierCache } from "@mms/be-core/cache";
import { rowToTenantUser, type TenantUserRow } from "./tenantUserRepositoryHydrate.js";
import { tenantUserIdWhere } from "./tenantUserLifecyclePersist.js";
import { omitUndefinedColumns, splitProfileFields } from "./tenantUserProfileHelpers.js";

export interface SingleUserUpdatePatch {
  role?: string;
  contactId?: string | null;
  loginEmail?: string;
  pendingLoginEmail?: string | null;
  emailVerifiedAt?: Date | null;
  passwordHash?: string;
  mustChangePassword?: boolean;
  name?: string;
  profilePatch?: Record<string, unknown>;
}

export interface SingleUserUpdateResult {
  status: "updated" | "conflict" | "not_found";
  row?: TenantUserRow;
}

const SINGLE_USER_COLUMNS = {
  id: tenantUsers.id,
  workspaceSubdomain: tenantUsers.workspaceSubdomain,
  loginEmail: tenantUsers.loginEmail,
  passwordHash: tenantUsers.passwordHash,
  name: tenantUsers.name,
  role: tenantUsers.role,
  contactId: tenantUsers.contactId,
  emailVerifiedAt: tenantUsers.emailVerifiedAt,
  pendingLoginEmail: tenantUsers.pendingLoginEmail,
  mustChangePassword: tenantUsers.mustChangePassword,
  createdAt: tenantUsers.createdAt,
  updatedAt: tenantUsers.updatedAt,
  deletedAt: tenantUsers.deletedAt,
  deletedBy: tenantUsers.deletedBy,
  deletionReason: tenantUsers.deletionReason,
  restoredAt: tenantUsers.restoredAt,
  restoredBy: tenantUsers.restoredBy,
  deletedWithCascade: tenantUsers.deletedWithCascade,
  profileJson: tenantUsers.profileJson,
} as const;

/** Looks up a tenant user by normalized loginEmail within one workspace. */
export async function findTenantUserByLoginEmail(
  workspaceSubdomain: string,
  email: string,
  options?: { includeDeleted?: boolean },
): Promise<TenantUserRow | null> {
  const subdomain = workspaceSubdomain.trim().toLowerCase();
  const normalized = email?.trim().toLowerCase();
  if (!subdomain || !normalized) return null;
  return withTenantRead(subdomain, async (tx) => {
    if (options?.includeDeleted) await enableIncludeDeleted(tx);
    const rows = await tx
      .select(SINGLE_USER_COLUMNS)
      .from(tenantUsers)
      .where(
        and(
          eq(tenantUsers.workspaceSubdomain, subdomain),
          sql`lower(${tenantUsers.loginEmail}) = ${normalized}`,
          ...(options?.includeDeleted ? [] : [isNull(tenantUsers.deletedAt)]),
        ),
      )
      .limit(1);
    const row = rows[0];
    return row ? rowToTenantUser(row) : null;
  });
}

/** Inserts a single new tenant user row without ON CONFLICT overwrite. */
export async function insertTenantUserRow(
  workspaceSubdomain: string,
  user: TenantUserRow,
): Promise<void> {
  const tenant = workspaceSubdomain.trim().toLowerCase();
  if (!tenant) {
    throw new Error("[insertTenantUserRow] workspaceSubdomain is required");
  }
  const processedUser = applyTitleCaseRecursive(user) as TenantUserRow;
  const { columns } = splitProfileFields({ ...processedUser, workspaceSubdomain: tenant });
  const now = new Date();
  const values = omitUndefinedColumns({
    ...columns,
    workspaceSubdomain: tenant,
    updatedAt: now,
  }) as typeof tenantUsers.$inferInsert;

  await withTenant(tenant, async (tx) => {
    await tx.insert(tenantUsers).values(values);
  });
  await invalidateMultiTierCache({ tenantId: tenant, domain: "users", key: columns.id });
}

export function toNaiveTimestamp(date: Date): string {
  const pad = (value: number, width = 2): string => String(value).padStart(width, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

/**
 * Updates a single active tenant user row inside `withTenant`, with optional
 * optimistic concurrency check (`expectedUpdatedAt`). Never touches sibling rows.
 */
export async function updateTenantUserRowById(
  workspaceSubdomain: string,
  id: string,
  patch: SingleUserUpdatePatch,
  options?: { expectedUpdatedAt?: Date | string | null },
): Promise<SingleUserUpdateResult> {
  const tenant = workspaceSubdomain.trim().toLowerCase();
  const cleanId = id?.trim();
  if (!tenant || !cleanId) return { status: "not_found" };

  let expectedDate: Date | undefined;
  if (options?.expectedUpdatedAt !== undefined && options.expectedUpdatedAt !== null) {
    const parsed =
      options.expectedUpdatedAt instanceof Date
        ? options.expectedUpdatedAt
        : new Date(String(options.expectedUpdatedAt));
    if (Number.isNaN(parsed.getTime())) {
      return { status: "conflict" };
    }
    expectedDate = parsed;
  }

  const result = await withTenant(tenant, async (tx) => {
    const existingRows = await tx
      .select(SINGLE_USER_COLUMNS)
      .from(tenantUsers)
      .where(and(tenantUserIdWhere(cleanId, tenant), isNull(tenantUsers.deletedAt)))
      .for("update")
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return { status: "not_found" as const };

    const nextProfile = {
      ...(existing.profileJson ?? {}),
    };
    if (patch.profilePatch) {
      for (const [key, val] of Object.entries(patch.profilePatch)) {
        if (val === undefined) continue;
        if (val === null) delete nextProfile[key];
        else nextProfile[key] = val;
      }
    }

    const updateSet: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (patch.role !== undefined) updateSet.role = patch.role;
    if (patch.contactId !== undefined) updateSet.contactId = patch.contactId;
    if (patch.loginEmail !== undefined) updateSet.loginEmail = patch.loginEmail;
    if (patch.pendingLoginEmail !== undefined)
      updateSet.pendingLoginEmail = patch.pendingLoginEmail;
    if (patch.emailVerifiedAt !== undefined) updateSet.emailVerifiedAt = patch.emailVerifiedAt;
    if (patch.passwordHash !== undefined) updateSet.passwordHash = patch.passwordHash;
    if (patch.mustChangePassword !== undefined) {
      updateSet.mustChangePassword = patch.mustChangePassword;
    }
    if (patch.name !== undefined) updateSet.name = patch.name;
    if (patch.profilePatch !== undefined) {
      updateSet.profileJson = Object.keys(nextProfile).length > 0 ? nextProfile : null;
    }

    const whereConditions = [tenantUserIdWhere(cleanId, tenant), isNull(tenantUsers.deletedAt)];
    if (expectedDate) {
      const naiveExpected = toNaiveTimestamp(expectedDate);
      whereConditions.push(
        or(
          sql`date_trunc('milliseconds', ${tenantUsers.updatedAt}) = ${naiveExpected}::timestamp`,
          sql`date_trunc('milliseconds', ${tenantUsers.updatedAt}) = ${expectedDate.toISOString()}::timestamptz`,
        )!,
      );
    }

    const updatedRows = await tx
      .update(tenantUsers)
      .set(updateSet)
      .where(and(...whereConditions))
      .returning(SINGLE_USER_COLUMNS);

    const updated = updatedRows[0];
    if (!updated) {
      return expectedDate ? ({ status: "conflict" } as const) : ({ status: "not_found" } as const);
    }
    return { status: "updated" as const, row: rowToTenantUser(updated) };
  });

  if (result.status === "updated") {
    await invalidateMultiTierCache({ tenantId: tenant, domain: "users", key: cleanId });
  }
  return result;
}
