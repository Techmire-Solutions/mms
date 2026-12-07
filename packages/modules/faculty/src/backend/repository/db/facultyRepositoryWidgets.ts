import { and, sql } from "drizzle-orm";
import type { FacultyWidgetAggregateResult, FacultyWidgetQuery } from "@mms/contracts";
import { groupIdenticalWidgetQueries } from "@mms/contracts";
import { withTenantRead } from "@mms/db/context";
import {
  activeWorkspaceWhere,
  resolveChartLimit,
  resolveFacultyFieldExpr,
  widgetFilterSql,
} from "./facultyRepositoryWidgetFilters.js";
import { facultyWithPrimaryAppointmentFromSql } from "./facultyPrimaryAppointmentSql.js";

/** SQL widget aggregates for faculty — LATERAL primary appointment for dept/desig grouping. */
export async function aggregateFacultyWidgetQueries(
  tenant: string,
  queries: FacultyWidgetQuery[],
): Promise<Record<string, FacultyWidgetAggregateResult>> {
  const subdomain = tenant.trim().toLowerCase();
  const results: Record<string, FacultyWidgetAggregateResult> = {};
  if (queries.length === 0) return results;

  return withTenantRead(subdomain, async (tx) => {
    const fromSql = facultyWithPrimaryAppointmentFromSql();
    const totalResult = await tx.execute<{ count: number }>(sql`
      SELECT count(*)::int AS count
      ${fromSql}
      WHERE ${activeWorkspaceWhere(subdomain)}
    `);
    const totalCount = Number(totalResult.rows[0]?.count ?? 0);

    const groups = groupIdenticalWidgetQueries(queries);
    const queryResults = await Promise.all(
      groups.map(async (group) => {
        const query = group[0];
        const filterSql = widgetFilterSql(query);
        const whereClause = filterSql
          ? and(activeWorkspaceWhere(subdomain), filterSql)
          : activeWorkspaceWhere(subdomain);
        const chartLimit = resolveChartLimit(query);

        const xAxis = query.xAxisField?.trim() || "status";
        const xAxisExpr = resolveFacultyFieldExpr(xAxis);
        const groupExpr = sql`COALESCE(NULLIF(trim(${xAxisExpr}::text), ''), 'Unknown')`;
        const target =
          query.operation === "sum" || query.operation === "avg"
            ? query.targetField?.trim() || ""
            : "";

        let value = 0;
        let chartData: { name: string; value: number }[];
        if (query.operation === "count" || query.operation === "percentage") {
          // One grouped statement serves both the card count (window total over
          // every group, before LIMIT) and the chart.
          const chartRows = await tx.execute<{
            name: string;
            value: number;
            filtered_total: number;
          }>(sql`
            SELECT
              ${groupExpr} AS name,
              count(*)::int AS value,
              (sum(count(*)) over ())::int AS filtered_total
            ${fromSql}
            WHERE ${whereClause}
            GROUP BY ${groupExpr}
            ORDER BY count(*) DESC
            LIMIT ${chartLimit}
          `);
          const filteredCount = Number(chartRows.rows[0]?.filtered_total ?? 0);
          value =
            query.operation === "percentage"
              ? totalCount > 0
                ? Math.round((filteredCount / totalCount) * 100)
                : 0
              : filteredCount;
          chartData = chartRows.rows.map((row) => ({
            name: row.name,
            value: Number(row.value ?? 0),
          }));
        } else if (target) {
          const targetExpr = resolveFacultyFieldExpr(target);
          const numericChart = await tx.execute<{
            name: string;
            sum: number;
            count: number;
            total_sum: number;
            total_count: number;
          }>(sql`
            SELECT
              ${groupExpr} AS name,
              coalesce(sum(NULLIF(trim(${targetExpr}::text), '')::numeric), 0) AS sum,
              count(*) FILTER (WHERE NULLIF(trim(${targetExpr}::text), '') IS NOT NULL)::int AS count,
              sum(coalesce(sum(NULLIF(trim(${targetExpr}::text), '')::numeric), 0)) over () AS total_sum,
              (sum(count(*) FILTER (WHERE NULLIF(trim(${targetExpr}::text), '') IS NOT NULL)) over ())::int AS total_count
            ${fromSql}
            WHERE ${whereClause}
            GROUP BY ${groupExpr}
            LIMIT ${chartLimit}
          `);
          const totalSum = Number(numericChart.rows[0]?.total_sum ?? 0);
          const totalNumericCount = Number(numericChart.rows[0]?.total_count ?? 0);
          value =
            query.operation === "sum"
              ? totalSum
              : totalNumericCount > 0
                ? Math.round(totalSum / totalNumericCount)
                : 0;
          chartData = numericChart.rows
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
          const chartRows = await tx.execute<{ name: string; value: number }>(sql`
            SELECT
              ${groupExpr} AS name,
              count(*)::int AS value
            ${fromSql}
            WHERE ${whereClause}
            GROUP BY ${groupExpr}
            ORDER BY count(*) DESC
            LIMIT ${chartLimit}
          `);
          chartData = chartRows.rows.map((row) => ({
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
