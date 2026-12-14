import { WORKSPACES_COLLECTION } from "@mms/contracts";
import { like, sql } from "drizzle-orm";
import { getRequestTenant, getRequestUserId } from "../http/index.js";
import { recordModernAuditEvent } from "../audit/index.js";
import { type AppDb, withTenant } from "@mms/db/context";
import { getQueryRows, saveCollection, saveObject } from "./documentStore.js";
import { logger } from "../logger/index.js";
import { getMinimalCollectionsForSeed, getMinimalObjects } from "@mms/db/seed";
import * as schema from "@mms/db/schema";
import {
  planTenantTableDeletes,
  type TenantDeletePlan,
  type TenantPurgeForeignKey,
} from "./dbPurgeOrder.js";

type TenantColumn = "workspace_subdomain" | "tenant_id";

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

/**
 * Lists the base tables that hold rows for one tenant column, in the historical
 * preference/priority order. That order is now only a stable tie-breaker: the delete
 * plan is derived from the live foreign-key graph so a parent can never be removed
 * before a table that still references it.
 */
async function listTenantTables(tx: AppDb, columnName: TenantColumn): Promise<string[]> {
  // `relkind` is restricted to base (`r`) and partitioned (`p`) tables: those are
  // the only relations PostgreSQL can DELETE from. Enumerating via
  // `information_schema.columns` also returned VIEWS that merely expose a tenant
  // column — `student_session_memberships` (migration 0181) — so the purge died
  // with `cannot delete from view`, rolled the platform deletion back and
  // answered 500 while deleting nothing.
  const result = await tx.execute(sql`
    SELECT c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE n.nspname = 'public'
      AND a.attname = ${columnName}
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND c.relkind IN ('r', 'p')
    ORDER BY
      CASE
        WHEN c.relname = 'contacts' THEN 6
        WHEN c.relname IN ('accounting_accounts', 'accounting_fiscal_years') THEN 5
        WHEN c.relname IN ('faculty_departments', 'faculty_designations', 'tenant_users') THEN 4
        WHEN c.relname IN ('faculty', 'finance_invoices') THEN 3
        WHEN c.relname IN ('sessions', 'questions', 'tests', 'finance_payments') THEN 2
        WHEN c.relname IN ('faculty_assignments', 'task_assignees', 'finance_payment_allocations', 'finance_invoice_lines', 'finance_credit_notes') THEN 1
        ELSE 0
      END ASC,
      c.relname ASC
  `);
  return getQueryRows<{ table_name: string }>(result).map((row) => row.table_name);
}

/** All public foreign keys, including their child column names (needed for self-references). */
async function listTenantForeignKeys(tx: AppDb): Promise<TenantPurgeForeignKey[]> {
  const result = await tx.execute(sql`
    SELECT
      child.relname AS child_table,
      parent.relname AS parent_table,
      string_agg(child_att.attname, ',' ORDER BY child_cols.ord) AS child_columns
    FROM pg_constraint con
    JOIN pg_class child ON child.oid = con.conrelid
    JOIN pg_namespace child_ns
      ON child_ns.oid = child.relnamespace AND child_ns.nspname = 'public'
    JOIN pg_class parent ON parent.oid = con.confrelid
    JOIN pg_namespace parent_ns
      ON parent_ns.oid = parent.relnamespace AND parent_ns.nspname = 'public'
    JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS child_cols(attnum, ord) ON true
    JOIN pg_attribute child_att
      ON child_att.attrelid = con.conrelid AND child_att.attnum = child_cols.attnum
    WHERE con.contype = 'f'
    GROUP BY con.oid, child.relname, parent.relname
  `);
  return getQueryRows<{
    child_table: string;
    parent_table: string;
    child_columns: string;
  }>(result).map((row) => ({
    childTable: row.child_table,
    parentTable: row.parent_table,
    childColumns: row.child_columns.split(",").filter(Boolean),
  }));
}

/**
 * RESTRICT self-references (designation parent, redemption reversal, …) fire while the
 * table is still half-deleted even when every row belongs to the tenant being purged.
 * Null the parent links first; all such hierarchy columns are nullable.
 */
async function clearSelfReferences(
  tx: AppDb,
  plan: TenantDeletePlan,
  columnName: TenantColumn,
  tenant: string,
): Promise<void> {
  for (const [tableName, columns] of plan.selfReferenceColumns) {
    if (columns.length === 0) continue;
    const assignments = columns.map((column) => `${quoteIdentifier(column)} = NULL`).join(", ");
    await tx.execute(sql`
      UPDATE ${sql.raw(quoteIdentifier(tableName))}
      SET ${sql.raw(assignments)}
      WHERE ${sql.raw(quoteIdentifier(columnName))} = ${tenant}
    `);
  }
}

async function deleteTenantRowsByColumn(
  tx: AppDb,
  columnName: TenantColumn,
  tenant: string,
): Promise<void> {
  // `include_deleted` is required so the soft-delete RLS policy does not hide
  // archived rows; without it a workspace purge silently leaves all trashed
  // records behind. `allow_hard_purge` bypasses the BEFORE DELETE trigger.
  await tx.execute(sql`
    SELECT
      set_config('app.include_deleted', 'true', true),
      set_config('app.allow_hard_purge', 'true', true)
  `);

  const tables = await listTenantTables(tx, columnName);
  const plan = planTenantTableDeletes(tables, await listTenantForeignKeys(tx), columnName);

  await clearSelfReferences(tx, plan, columnName, tenant);

  for (const tableName of plan.orderedTables) {
    await tx.execute(sql`
      DELETE FROM ${sql.raw(quoteIdentifier(tableName))}
      WHERE ${sql.raw(quoteIdentifier(columnName))} = ${tenant}
    `);
  }
}

/**
 * Tenant-scoped teardown hooks owned by the app layer (`services/workspaceService`,
 * `services/dbSyncService`). `db/` must not import a service: that edge is half of
 * the `db ↔ services` kernel cycle (docs/monorepo-migration-plan.md §6.1).
 */
export interface TenantPurgeHooks {
  /** Delete the workspace's ephemeral auth artifacts (handoff/2FA/refresh). */
  deleteAuthArtifacts: (tenant: string) => Promise<void>;
  /**
   * Delete the workspace's exported artifacts from storage. Injected by the app
   * (`services/workspaceService`) so this package never imports an app config.
   */
  deleteExportBlobs?: (tenant: string) => Promise<unknown>;
}

async function purgeInTransaction(
  tx: AppDb,
  tenant: string,
  hooks: TenantPurgeHooks,
): Promise<void> {
  const prefix = `t:${tenant}:`;
  await tx.delete(schema.collections).where(like(schema.collections.name, `${prefix}%`));
  await tx.delete(schema.objects).where(like(schema.objects.key, `${prefix}%`));
  await deleteTenantRowsByColumn(tx, "tenant_id", tenant);
  await deleteTenantRowsByColumn(tx, "workspace_subdomain", tenant);
  await hooks.deleteAuthArtifacts(tenant);
}

/**
 * Deletes all database rows scoped to a workspace subdomain.
 * Does not modify the global workspaces registry; platform deletion removes that separately.
 * Pass `{ tx }` to join an existing transaction (workspace reset).
 */
export async function purgeTenantDataBySubdomain(
  subdomain: string,
  hooks: TenantPurgeHooks,
  options?: { tx?: AppDb },
): Promise<void> {
  const tenant = subdomain.trim().toLowerCase();
  if (!tenant) {
    throw new Error("Subdomain is required to purge tenant data");
  }
  if (options?.tx) {
    await purgeInTransaction(options.tx, tenant, hooks);
    await deleteTenantExportBlobs(tenant, hooks);
    return;
  }
  await withTenant(tenant, (tx) => purgeInTransaction(tx, tenant, hooks));
  await deleteTenantExportBlobs(tenant, hooks);
}

/** Export blobs live outside the DB and would outlive a purged workspace otherwise. */
async function deleteTenantExportBlobs(tenant: string, hooks: TenantPurgeHooks): Promise<void> {
  await hooks.deleteExportBlobs?.(tenant).catch((error: unknown) => {
    logger.warn({ tenant, err: error }, "Failed to delete tenant export blobs");
  });
}

/**
 * Resets only the current tenant's data and reseeds minimal defaults, atomically:
 * a failure at any point rolls the purge and the reseed back together.
 */
export async function resetTenantData(hooks: TenantPurgeHooks): Promise<void> {
  const tenant = getRequestTenant();
  if (!tenant) {
    throw new Error("Tenant context is required to reset workspace data");
  }
  const normalized = tenant.trim().toLowerCase();

  await withTenant(normalized, async (tx) => {
    await purgeInTransaction(tx, normalized, hooks);

    const collections = await getMinimalCollectionsForSeed();
    for (const [name, collectionItems] of Object.entries(collections)) {
      if (name === WORKSPACES_COLLECTION) continue;
      await saveCollection(name, collectionItems as unknown[]);
    }
    for (const [key, objectValue] of Object.entries(getMinimalObjects())) {
      await saveObject(key, objectValue);
    }

    await recordModernAuditEvent({
      workspaceSubdomain: normalized,
      tableName: "workspace",
      recordId: normalized,
      actionType: "DELETE",
      realUserId: getRequestUserId() ?? "system",
      newState: { summary: "Workspace reset to minimal defaults", action: "reset" },
    });
  });
}
