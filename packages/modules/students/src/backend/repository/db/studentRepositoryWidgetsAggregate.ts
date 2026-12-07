import { and, eq, sql } from "drizzle-orm";
import type { StudentsWidgetAggregateResult, StudentsWidgetQuery } from "@mms/contracts";
import { groupIdenticalWidgetQueries } from "@mms/contracts";
import { students, contacts } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";
import {
  activeWorkspaceWhere,
  resolveChartLimit,
  resolveStudentFieldExpr,
  widgetFilterSql,
  widgetNeedsContactsJoin,
} from "./studentRepositoryWidgetsSql.js";
import { studentScopeExistsSql } from "./studentScopeSql.js";

/** SQL widget aggregates for students (Contacts parity). */
export async function aggregateStudentsWidgetQueries(
  tenant: string,
  queries: StudentsWidgetQuery[],
  scopedSectionIds?: string[],
): Promise<Record<string, StudentsWidgetAggregateResult>> {
  const subdomain = tenant.trim().toLowerCase();
  const results: Record<string, StudentsWidgetAggregateResult> = {};
  if (queries.length === 0) return results;

  return withTenantRead(subdomain, async (tx) => {
    const scopeClause = scopedSectionIds
      ? studentScopeExistsSql(subdomain, scopedSectionIds)
      : undefined;
    const baseWhere = scopeClause
      ? and(activeWorkspaceWhere(subdomain), scopeClause)
      : activeWorkspaceWhere(subdomain);

    const totalRows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(students)
      .where(baseWhere);
    const totalCount = Number(totalRows[0]?.count ?? 0);

    const contactsJoinOn = and(
      eq(contacts.workspaceSubdomain, students.workspaceSubdomain),
      eq(contacts.id, students.contactId),
    );

    const groups = groupIdenticalWidgetQueries(queries);
    const queryResults = await Promise.all(
      groups.map(async (group) => {
        const query = group[0];
        const useJoined = widgetNeedsContactsJoin(query);
        const filterSql = widgetFilterSql(query, useJoined);
        const whereClause = filterSql ? and(baseWhere, filterSql) : baseWhere;
        const chartLimit = resolveChartLimit(query);

        const xAxis = query.xAxisField?.trim() || "status";
        const xAxisExpr = resolveStudentFieldExpr(xAxis, useJoined);
        const groupExpr = sql<string>`COALESCE(NULLIF(trim(${xAxisExpr}::text), ''), 'Unknown')`;
        const target =
          query.operation === "sum" || query.operation === "avg"
            ? query.targetField?.trim() || ""
            : "";

        let value = 0;
        let chartData: { name: string; value: number }[];
        if (query.operation === "count" || query.operation === "percentage") {
          /**
           * Card value and chart share one grouped statement. `sum(count(*))
           * over ()` is the filtered row count over every group, evaluated
           * before LIMIT truncates the chart page.
           */
          const countChartFields = {
            name: groupExpr,
            value: sql<number>`count(*)::int`,
            filteredTotal: sql<number>`(sum(count(*)) over ())::int`,
          };
          const chartRows = useJoined
            ? await tx
                .select(countChartFields)
                .from(students)
                .leftJoin(contacts, contactsJoinOn)
                .where(whereClause)
                .groupBy(groupExpr)
                .orderBy(sql`count(*) desc`)
                .limit(chartLimit)
            : await tx
                .select(countChartFields)
                .from(students)
                .where(whereClause)
                .groupBy(groupExpr)
                .orderBy(sql`count(*) desc`)
                .limit(chartLimit);
          const filteredCount = Number(chartRows[0]?.filteredTotal ?? 0);
          value =
            query.operation === "percentage"
              ? totalCount > 0
                ? Math.round((filteredCount / totalCount) * 100)
                : 0
              : filteredCount;
          chartData = chartRows.map((row) => ({
            name: row.name,
            value: Number(row.value ?? 0),
          }));
        } else if (target) {
          const targetExpr = resolveStudentFieldExpr(target, useJoined);
          /**
           * Numeric card value + chart in one grouped statement. The window
           * totals aggregate every group before LIMIT, so a truncated chart page
           * cannot under-count the card (the previous separate aggregate query
           * existed only for that reason).
           */
          const numericSumExpr = sql<number>`coalesce(sum(CASE WHEN ${targetExpr}::text ~ '^-?[0-9]+(\.[0-9]+)?$' THEN ${targetExpr}::text::numeric ELSE 0 END), 0)`;
          const numericCountExpr = sql<number>`count(*) FILTER (WHERE ${targetExpr}::text ~ '^-?[0-9]+(\.[0-9]+)?$')::int`;
          const chartFields = {
            name: groupExpr,
            sum: numericSumExpr,
            count: numericCountExpr,
            totalSum: sql<string>`sum(coalesce(sum(CASE WHEN ${targetExpr}::text ~ '^-?[0-9]+(\.[0-9]+)?$' THEN ${targetExpr}::text::numeric ELSE 0 END), 0)) over ()`,
            totalCount: sql<number>`(sum(count(*) FILTER (WHERE ${targetExpr}::text ~ '^-?[0-9]+(\.[0-9]+)?$')) over ())::int`,
          };
          const numericChart = useJoined
            ? await tx
                .select(chartFields)
                .from(students)
                .leftJoin(contacts, contactsJoinOn)
                .where(whereClause)
                .groupBy(groupExpr)
                .limit(chartLimit)
            : await tx
                .select(chartFields)
                .from(students)
                .where(whereClause)
                .groupBy(groupExpr)
                .limit(chartLimit);
          const totalSum = Number(numericChart[0]?.totalSum ?? 0);
          const totalNumericCount = Number(numericChart[0]?.totalCount ?? 0);
          value =
            query.operation === "sum"
              ? totalSum
              : totalNumericCount > 0
                ? Math.round(totalSum / totalNumericCount)
                : 0;
          chartData = numericChart
            .map((row) => {
              const sum = Number(row.sum ?? 0);
              const count = Number(row.count ?? 0);
              return {
                name: row.name,
                value: query.operation === "sum" ? sum : count > 0 ? Math.round(sum / count) : 0,
              };
            })
            .sort((a, b) => b.value - a.value)
            .slice(0, chartLimit);
        } else {
          // sum/avg without a target: value stays 0, chart is a row count.
          const countChartFields = {
            name: groupExpr,
            value: sql<number>`count(*)::int`,
          };
          const chartRows = useJoined
            ? await tx
                .select(countChartFields)
                .from(students)
                .leftJoin(contacts, contactsJoinOn)
                .where(whereClause)
                .groupBy(groupExpr)
                .orderBy(sql`count(*) desc`)
                .limit(chartLimit)
            : await tx
                .select(countChartFields)
                .from(students)
                .where(whereClause)
                .groupBy(groupExpr)
                .orderBy(sql`count(*) desc`)
                .limit(chartLimit);
          chartData = chartRows.map((row) => ({
            name: row.name,
            value: Number(row.value ?? 0),
          }));
        }

        return {
          ids: group.map((entry) => entry.id),
          result: { value, totalCount, chartData },
        };
      }),
    );

    for (const { ids, result } of queryResults) {
      for (const id of ids) {
        results[id] = result;
      }
    }

    return results;
  });
}
