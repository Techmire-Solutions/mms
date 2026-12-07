import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import type { WidgetAggregateResult, WidgetQuery } from "@mms/contracts";
import { groupIdenticalWidgetQueries } from "@mms/contracts";
import { financeInvoices } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";

function activeWorkspaceWhere(subdomain: string): SQL {
  return and(eq(financeInvoices.workspaceSubdomain, subdomain), isNull(financeInvoices.deletedAt))!;
}

const FIELD_TO_SQL_COLUMN: Record<string, string> = {
  status: "status",
  class: "class",
  session: "session",
  dueDate: "due_date",
  paidDate: "paid_date",
  baseFee: "base_fee",
  discountAmt: "discount_amt",
  finalAmt: "final_amt",
  paidAmt: "paid_amt",
};

function resolveSqlColumn(field: string): SQL {
  const col = FIELD_TO_SQL_COLUMN[field] ?? "status";
  return sql.raw(`"finance_invoices"."${col}"`);
}

function singleFilterSql(
  field: string | undefined,
  operator: WidgetQuery["filterOperator"],
  value: string | undefined,
): SQL | null {
  const trimmedField = field?.trim();
  if (!trimmedField || value == null || value === "") return null;
  const colSql = resolveSqlColumn(trimmedField);
  const op = operator ?? "equals";
  if (op === "equals") {
    return sql`lower(trim(${colSql}::text)) = ${value.trim().toLowerCase()}`;
  }
  if (op === "contains") {
    return sql`lower(${colSql}::text) LIKE ${`%${value.trim().toLowerCase()}%`}`;
  }
  if (op === "gt") {
    const num = Number(value);
    if (!Number.isFinite(num)) return null;
    return sql`${colSql}::numeric > ${num}`;
  }
  if (op === "lt") {
    const num = Number(value);
    if (!Number.isFinite(num)) return null;
    return sql`${colSql}::numeric < ${num}`;
  }
  return null;
}

function widgetFilterSql(query: WidgetQuery): SQL | null {
  return singleFilterSql(query.filterField, query.filterOperator, query.filterValue);
}

export async function aggregateFinanceWidgetQueries(
  tenant: string,
  queries: WidgetQuery[],
): Promise<Record<string, WidgetAggregateResult>> {
  const subdomain = tenant.trim().toLowerCase();
  const results: Record<string, WidgetAggregateResult> = {};
  if (queries.length === 0) return results;

  return withTenantRead(subdomain, async (tx) => {
    const totalRows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(financeInvoices)
      .where(activeWorkspaceWhere(subdomain));
    const totalCount = Number(totalRows[0]?.count ?? 0);

    const groups = groupIdenticalWidgetQueries(queries);
    const queryResults = await Promise.all(
      groups.map(async (group) => {
        const query = group[0];
        const filterSql = widgetFilterSql(query);
        const whereClause = filterSql
          ? and(activeWorkspaceWhere(subdomain), filterSql)
          : activeWorkspaceWhere(subdomain);
        const chartLimit = Math.max(1, Math.min(query.chartLimit ?? 8, 50));

        const xAxis = query.xAxisField?.trim() || "status";
        const xAxisColSql = resolveSqlColumn(xAxis);
        const groupExpr = sql<string>`COALESCE(NULLIF(trim(${xAxisColSql}::text), ''), 'Unknown')`;
        const target =
          query.operation === "sum" || query.operation === "avg"
            ? query.targetField?.trim() || ""
            : "";

        // One grouped statement per widget supplies the card value, the
        // "x of y matched" count (window total over every group, before LIMIT)
        // and the chart. The previous shape ran a matched-count scan, then a
        // separate value aggregate, then the chart.
        let value: number;
        let matchedCount: number;
        let chartData: { name: string; value: number }[];
        if (target) {
          const targetColSql = resolveSqlColumn(target);
          const sortExpr =
            query.operation === "sum"
              ? sql`coalesce(sum(${targetColSql}::numeric), 0) desc`
              : sql`coalesce(sum(${targetColSql}::numeric), 0) / nullif(count(*) FILTER (WHERE ${targetColSql} IS NOT NULL), 0) desc`;
          const numericChart = await tx
            .select({
              name: groupExpr,
              sum: sql<string>`coalesce(sum(${targetColSql}::numeric), 0)`,
              count: sql<number>`count(*) FILTER (WHERE ${targetColSql} IS NOT NULL)::int`,
              totalSum: sql<string>`sum(coalesce(sum(${targetColSql}::numeric), 0)) over ()`,
              totalNumericCount: sql<number>`(sum(count(*) FILTER (WHERE ${targetColSql} IS NOT NULL)) over ())::int`,
              totalFilteredCount: sql<number>`(sum(count(*)) over ())::int`,
            })
            .from(financeInvoices)
            .where(whereClause)
            .groupBy(groupExpr)
            .orderBy(sortExpr)
            .limit(chartLimit);
          const totalSum = Number(numericChart[0]?.totalSum ?? 0);
          const totalNumericCount = Number(numericChart[0]?.totalNumericCount ?? 0);
          matchedCount = Number(numericChart[0]?.totalFilteredCount ?? 0);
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
          const chartRows = await tx
            .select({
              name: groupExpr,
              value: sql<number>`count(*)::int`,
              filteredTotal: sql<number>`(sum(count(*)) over ())::int`,
            })
            .from(financeInvoices)
            .where(whereClause)
            .groupBy(groupExpr)
            .orderBy(sql`count(*) desc`)
            .limit(chartLimit);
          matchedCount = Number(chartRows[0]?.filteredTotal ?? 0);
          value =
            query.operation === "percentage"
              ? totalCount > 0
                ? Math.round((matchedCount / totalCount) * 100)
                : 0
              : matchedCount;
          chartData = chartRows.map((row) => ({
            name: row.name,
            value: Number(row.value ?? 0),
          }));
        }

        return {
          ids: group.map((entry) => entry.id),
          result: { value, totalCount, matchedCount, chartData },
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
