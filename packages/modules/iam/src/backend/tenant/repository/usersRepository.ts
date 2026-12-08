import type { ActivityLog, UsersListQuery, UsersCommandMetricsSnapshot } from "@mms/contracts";
import type {
  SingleUserUpdatePatch,
  SingleUserUpdateResult,
  TenantUserRow,
} from "./db/tenantUserRepository.js";
import type { DueRoleExpiryUser } from "./db/tenantUserRoleExpiryRepository.js";

export type { DueRoleExpiryUser };

/**
 * Sole storage gateway for the users module (tenant users + activity logs).
 *
 * Mirrors the `contacts`/`sessions`/`enrollments`/`finance`/`attendance`/`hasanat`/
 * `questionBank`/`examinations`/`obligations`/`accounting`/`messaging` reference
 * pattern: routes and use-cases depend on this interface (never on Drizzle
 * directly), and the Drizzle-backed adapter is the only implementation. Tests
 * can inject a fake repository at the seam.
 */
export interface UsersRepository {
  // Tenant users
  listTenantUsersPage(
    tenant: string,
    query: UsersListQuery & { includeDeleted?: boolean },
  ): Promise<{
    rows: TenantUserRow[];
    total: number;
    page: number;
    limit: number;
    hasMore: boolean;
    nextCursor?: string;
  }>;
  countTenantUsersActive(tenant: string): Promise<number>;
  aggregateUsersCommandMetrics(
    tenant: string,
    periodDays?: number,
  ): Promise<UsersCommandMetricsSnapshot>;
  /**
   * Tenant-scoped lookups. The workspace is the first argument and is
   * mandatory — `tenant_users` rows are isolated by RLS, and an id-only read
   * runs with RLS bypassed, so it must never be used from a tenant route.
   */
  listTenantUsersByIds(
    tenant: string,
    ids: string[],
    options?: { includeDeleted?: boolean },
  ): Promise<TenantUserRow[]>;
  findTenantUserRowById(
    tenant: string,
    id: string,
    options?: { includeDeleted?: boolean },
  ): Promise<TenantUserRow | null>;
  findTenantUserByLoginEmail(
    tenant: string,
    email: string,
    options?: { includeDeleted?: boolean },
  ): Promise<TenantUserRow | null>;
  insertTenantUserRow(tenant: string, user: TenantUserRow): Promise<void>;
  updateTenantUserRowById(
    tenant: string,
    id: string,
    patch: SingleUserUpdatePatch,
    options?: { expectedUpdatedAt?: Date | string | null },
  ): Promise<SingleUserUpdateResult>;
  softDeleteTenantUserRow(
    tenant: string,
    id: string,
    deletedBy: string,
    options?: { deletionReason?: string | null; deletedWithCascade?: boolean },
  ): Promise<boolean>;
  restoreTenantUserRow(tenant: string, id: string, restoredBy?: string): Promise<boolean>;
  verifyTenantUserEmailRow(tenant: string, id: string): Promise<boolean>;
  resetTenantUserPasswordRow(tenant: string, id: string, passwordHash: string): Promise<boolean>;
  /** Users whose temporary-role expiry is due (used by the expiry sweep). */
  listTenantUsersDueRoleExpiry(tenant: string, now?: Date): Promise<DueRoleExpiryUser[]>;
  /**
   * Atomically withdraws one due temporary role. Returns `null` when another
   * worker already claimed it, so each expiry is applied and audited once.
   */
  claimExpiredTemporaryRole(
    tenant: string,
    id: string,
    options: { now?: Date; priorRole: string | null },
  ): Promise<{ applied: "reverted" | "suspended" } | null>;

  // Activity logs
  listActivityLogsByWorkspace(tenant: string): Promise<ActivityLog[]>;
  findActivityLogById(tenant: string, id: string): Promise<ActivityLog | null>;
  findActivityLogsByIds(tenant: string, ids: string[]): Promise<ActivityLog[]>;
  saveActivityLog(tenant: string, record: ActivityLog): Promise<void>;
  bulkSaveActivityLogs(tenant: string, records: ActivityLog[]): Promise<void>;
  replaceActivityLogsForWorkspace(tenant: string, records: ActivityLog[]): Promise<void>;
}
