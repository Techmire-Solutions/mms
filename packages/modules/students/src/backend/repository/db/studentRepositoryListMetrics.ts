import { and, eq, isNull, sql } from "drizzle-orm";
import {
  MODULE_METRICS_DEFAULT_PERIOD_DAYS,
  type StudentsCommandMetricsSnapshot,
} from "@mms/contracts";
import { students } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";
import { statusExpr } from "./studentRepositoryListQuery.js";
import { studentScopeExistsSql } from "./studentScopeSql.js";

/** SQL aggregates for Students command-centre metrics (active rows only). */
export async function aggregateStudentsCommandMetrics(
  tenant: string,
  periodDays: number = MODULE_METRICS_DEFAULT_PERIOD_DAYS,
  scopedSectionIds?: string[],
): Promise<StudentsCommandMetricsSnapshot> {
  const subdomain = tenant.trim().toLowerCase();
  return withTenantRead(subdomain, async (tx) => {
    const sinceInterval = sql`NOW() - (${periodDays} * INTERVAL '1 day')`;
    const priorSinceInterval = sql`NOW() - (${periodDays * 2} * INTERVAL '1 day')`;

    const rows = await tx
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) FILTER (WHERE ${statusExpr()} = 'active')::int`,
        inactive: sql<number>`count(*) FILTER (WHERE ${statusExpr()} = 'inactive')::int`,
        suspended: sql<number>`count(*) FILTER (WHERE ${statusExpr()} = 'suspended')::int`,
        // Keep `registered_date` un-cast: `registered_date::timestamptz` is not
        // immutable/sargable and escaped the date index. Compare the date column
        // to a date boundary and fall back to the timestamp only when it is null.
        newThisPeriod: sql<number>`count(*) FILTER (WHERE COALESCE(
          ${students.registeredDate} >= (${sinceInterval})::date,
          ${students.createdAt} >= ${sinceInterval}
        ))::int`,
        // Same-length window just before `newThisPeriod`; baseline for growth rate.
        newPriorPeriod: sql<number>`count(*) FILTER (WHERE COALESCE(
          ${students.registeredDate} >= (${priorSinceInterval})::date
            AND ${students.registeredDate} < (${sinceInterval})::date,
          ${students.createdAt} >= ${priorSinceInterval}
            AND ${students.createdAt} < ${sinceInterval}
        ))::int`,
      })
      .from(students)
      .where(
        and(
          eq(students.workspaceSubdomain, subdomain),
          isNull(students.deletedAt),
          ...(scopedSectionIds ? [studentScopeExistsSql(subdomain, scopedSectionIds)] : []),
        ),
      );

    const row = rows[0];
    return {
      total: Number(row?.total ?? 0),
      active: Number(row?.active ?? 0),
      inactive: Number(row?.inactive ?? 0),
      suspended: Number(row?.suspended ?? 0),
      newThisPeriod: Number(row?.newThisPeriod ?? 0),
      newPriorPeriod: Number(row?.newPriorPeriod ?? 0),
    };
  });
}
