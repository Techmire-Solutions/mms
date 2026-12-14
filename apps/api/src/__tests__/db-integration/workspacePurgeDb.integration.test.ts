import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeDatabase, getRootDb } from "@mms/db/client";
import { applyDrizzleMigrations } from "@mms/db/migrations";
import { purgeTenantDataBySubdomain } from "../../db/dbPurge.js";
import { requireDatabaseConnection, uniqueTenant } from "./dbTestSupport.js";

/**
 * Regression guard for platform workspace deletion.
 *
 * `deleteWorkspace()` purges a tenant by enumerating every relation carrying a
 * `workspace_subdomain` / `tenant_id` column and issuing `DELETE FROM` against
 * each one. `information_schema.columns` also lists VIEWS, and migration 0181
 * exposes `student_session_memberships` as a view over `workspace_subdomain`.
 * The purge therefore died with `cannot delete from view
 * "student_session_memberships"`, rolled the whole transaction back, and the
 * console's `DELETE /api/platform/workspaces/:subdomain` answered 500 while
 * deleting nothing.
 *
 * A purge must only ever address relations PostgreSQL can actually delete from
 * (base and partitioned tables) — never views, materialized views or foreign
 * tables that merely expose a tenant column.
 */
const SUBDOMAIN = uniqueTenant("purge-view");
const CONTACT_ID = `purge-contact-${SUBDOMAIN}`;
const JOB_ID = `purge-job-${SUBDOMAIN}`;
const USER_ID = `purge-user-${SUBDOMAIN}`;
const FACULTY_EMPLOYMENT_ID = `purge-employment-${SUBDOMAIN}`;
const FACULTY_ID = `purge-faculty-${SUBDOMAIN}`;

const noopHooks = {
  deleteAuthArtifacts: async (): Promise<void> => undefined,
  deleteExportBlobs: async (): Promise<void> => undefined,
};

/** Row count for `relation` scoped to this test's tenant column. */
async function tenantRowCount(relation: string, column: string): Promise<number> {
  const result = await getRootDb().execute(sql`
    SELECT count(*)::int AS count
    FROM ${sql.raw(`"${relation}"`)}
    WHERE ${sql.raw(`"${column}"`)} = ${SUBDOMAIN}
  `);
  return (result.rows[0] as { count: number }).count;
}

/** Hard-deletes anything this suite seeded, bypassing the soft-delete triggers. */
async function purgeTestTenantRows(): Promise<void> {
  await getRootDb().transaction(async (tx) => {
    await tx.execute(sql`
      SELECT
        set_config('app.include_deleted', 'true', true),
        set_config('app.allow_hard_purge', 'true', true),
        set_config('app.rls_bypass', 'on', true)
    `);
    // Designations reference each other (RESTRICT) and reference departments; break the
    // self-reference before removing the fixture so test cleanup stays independent of the
    // production purge under test.
    await tx.execute(
      sql`UPDATE "faculty_designations" SET "parent_designation_id" = NULL WHERE "workspace_subdomain" = ${SUBDOMAIN}`,
    );
    await tx.execute(
      sql`DELETE FROM "faculty_designations" WHERE "workspace_subdomain" = ${SUBDOMAIN}`,
    );
    await tx.execute(
      sql`DELETE FROM "faculty_departments" WHERE "workspace_subdomain" = ${SUBDOMAIN}`,
    );
    await tx.execute(sql`DELETE FROM "contacts" WHERE "workspace_subdomain" = ${SUBDOMAIN}`);
    await tx.execute(sql`DELETE FROM "background_jobs" WHERE "tenant_id" = ${SUBDOMAIN}`);
    await tx.execute(sql`DELETE FROM "tenant_users" WHERE "workspace_subdomain" = ${SUBDOMAIN}`);
    await tx.execute(sql`DELETE FROM "workspaces" WHERE "subdomain" = ${SUBDOMAIN}`);
  });
}

beforeAll(async () => {
  await requireDatabaseConnection();
  await applyDrizzleMigrations();
  await purgeTestTenantRows();

  const db = getRootDb();
  await db.execute(sql`
    INSERT INTO "workspaces" ("id", "subdomain", "madrasa_name")
    VALUES (${`purge-ws-${SUBDOMAIN}`}, ${SUBDOMAIN}, 'Purge Regression Madrasa')
  `);
  await db.execute(sql`
    INSERT INTO "contacts" ("id", "workspace_subdomain", "first_name", "name")
    VALUES (${CONTACT_ID}, ${SUBDOMAIN}, 'Purge', 'Purge Regression Contact')
  `);
  await db.execute(sql`
    INSERT INTO "tenant_users" ("id", "workspace_subdomain", "login_email", "name", "password_hash", "role")
    VALUES (${USER_ID}, ${SUBDOMAIN}, ${`${USER_ID}@purge.test`}, 'Purge User', 'x', 'user')
  `);
  // `background_jobs` is the table keyed by `tenant_id` rather than
  // `workspace_subdomain`, so this also covers the second purge branch.
  await db.execute(sql`
    INSERT INTO "background_jobs" ("id", "tenant_id", "user_id", "module_id", "kind", "label", "payload")
    VALUES (${JOB_ID}, ${SUBDOMAIN}, ${USER_ID}, 'contacts', 'export', 'Purge regression job', '{}'::jsonb)
  `);
  // The production 500 reproduction: faculty references its employment (RESTRICT), so the
  // employment row must not be deleted before the faculty row.
  await db.execute(sql`
    INSERT INTO "faculty_employments" ("id", "workspace_subdomain", "contact_id")
    VALUES (${FACULTY_EMPLOYMENT_ID}, ${SUBDOMAIN}, ${CONTACT_ID})
  `);
  await db.execute(sql`
    INSERT INTO "faculty" ("id", "workspace_subdomain", "employment_id")
    VALUES (${FACULTY_ID}, ${SUBDOMAIN}, ${FACULTY_EMPLOYMENT_ID})
  `);
  // FK-linked catalog rows that used to make the purge fail: a designation references its
  // department (RESTRICT) and a child designation references its parent (self-RESTRICT).
  await db.execute(sql`
    INSERT INTO "faculty_departments" ("id", "workspace_subdomain", "name")
    VALUES (${`purge-dept-${SUBDOMAIN}`}, ${SUBDOMAIN}, 'Purge Regression Department')
  `);
  await db.execute(sql`
    INSERT INTO "faculty_designations"
      ("id", "workspace_subdomain", "department_id", "name", "hierarchy_rank")
    VALUES (${`purge-desig-parent-${SUBDOMAIN}`}, ${SUBDOMAIN}, ${`purge-dept-${SUBDOMAIN}`}, 'Purge Regression Designation', 1)
  `);
  await db.execute(sql`
    INSERT INTO "faculty_designations"
      ("id", "workspace_subdomain", "department_id", "parent_designation_id", "name", "hierarchy_rank")
    VALUES (${`purge-desig-child-${SUBDOMAIN}`}, ${SUBDOMAIN}, ${`purge-dept-${SUBDOMAIN}`}, ${`purge-desig-parent-${SUBDOMAIN}`}, 'Purge Regression Sub-designation', 2)
  `);
});

afterAll(async () => {
  await purgeTestTenantRows();
  await closeDatabase();
});

describe("workspace data purge", () => {
  it("still has the tenant-scoped view that used to crash the purge", async () => {
    const result = await getRootDb().execute(sql`
      SELECT c.relkind AS relkind
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'student_session_memberships'
    `);
    // If this view is ever replaced by a table the regression becomes untestable,
    // so fail loudly instead of silently passing on an already-fixed schema.
    expect((result.rows[0] as { relkind: string } | undefined)?.relkind).toBe("v");
  });

  it("purges FK-linked base tables on both tenant columns without deleting from views", async () => {
    // Precondition: both FK edges are present, so an order-insensitive purge would fail.
    expect(await tenantRowCount("faculty_departments", "workspace_subdomain")).toBe(1);
    expect(await tenantRowCount("faculty_designations", "workspace_subdomain")).toBe(2);
    expect(await tenantRowCount("faculty_employments", "workspace_subdomain")).toBe(1);
    expect(await tenantRowCount("faculty", "workspace_subdomain")).toBe(1);

    await expect(purgeTenantDataBySubdomain(SUBDOMAIN, noopHooks)).resolves.toBeUndefined();

    expect(await tenantRowCount("contacts", "workspace_subdomain")).toBe(0);
    expect(await tenantRowCount("background_jobs", "tenant_id")).toBe(0);
    expect(await tenantRowCount("faculty_designations", "workspace_subdomain")).toBe(0);
    expect(await tenantRowCount("faculty_departments", "workspace_subdomain")).toBe(0);
    expect(await tenantRowCount("faculty_employments", "workspace_subdomain")).toBe(0);
    expect(await tenantRowCount("faculty", "workspace_subdomain")).toBe(0);
  });

  it("leaves the global workspaces registry for the caller to delete", async () => {
    const result = await getRootDb().execute(sql`
      SELECT count(*)::int AS count FROM "workspaces" WHERE "subdomain" = ${SUBDOMAIN}
    `);
    expect((result.rows[0] as { count: number }).count).toBe(1);
  });
});
