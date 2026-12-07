import { sql } from "drizzle-orm";
import { activeDb } from "@mms/db/client";

/**
 * Audit-trail partition DDL adapter. Extracted from
 * `services/auditPartitionService.ts` so the kernel service holds only the
 * provisioning policy and no Drizzle/SQL (`mms-structure-naming.mdc` §1).
 */

/** True when the relation exists as a table/partition. */
export async function auditPartitionExists(name: string): Promise<boolean> {
  const db = activeDb();
  const present = await db.execute(
    sql`SELECT 1 FROM pg_class WHERE relname = ${name} AND relkind = 'r' LIMIT 1`,
  );
  return (present.rows?.length ?? 0) > 0;
}

/** `CREATE TABLE IF NOT EXISTS ... PARTITION OF` with validated literals. */
export async function createAuditPartition(name: string, from: string, to: string): Promise<void> {
  const db = activeDb();
  await db.execute(
    sql.raw(
      `CREATE TABLE IF NOT EXISTS "${name}" PARTITION OF "audit_trail_events" ` +
        `FOR VALUES FROM ('${from}') TO ('${to}')`,
    ),
  );
}

/** Apply the parent's tenant policy to a fresh partition (DDL is single-statement). */
export async function applyAuditPartitionRls(statements: readonly string[]): Promise<void> {
  const db = activeDb();
  for (const statement of statements) {
    await db.execute(sql.raw(statement));
  }
}

/** Rows currently stranded in the DEFAULT partition (retention signal). */
export async function countAuditDefaultPartitionRows(): Promise<number> {
  const db = activeDb();
  const result = await db.execute(
    sql`SELECT count(*)::int AS count FROM "audit_trail_events_default"`,
  );
  const row = result.rows?.[0] as { count?: number } | undefined;
  return Number(row?.count ?? 0);
}
