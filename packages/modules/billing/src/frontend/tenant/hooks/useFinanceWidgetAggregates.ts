import { apiContract } from "@mms/fe-core/api/tsRest";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchWidgetAggregatesBatched } from "@mms/fe-core/lib/widgetAggregatesBatch";
import type { WidgetQuery } from "@mms/contracts";
import { FINANCE_WIDGET_AGGREGATES_QUERY_KEY } from "./financeQueryKeys";

/** Widget aggregate request — shared query + FE collection filter (mirrors students). */
export type FinanceWidgetAggregateWidgetInput = WidgetQuery & {
  collection: string;
};

const VALID_OPERATIONS = new Set<WidgetQuery["operation"]>(["count", "sum", "avg", "percentage"]);

export function toFinanceWidgetQuery(widget: FinanceWidgetAggregateWidgetInput): WidgetQuery {
  return {
    id: widget.id,
    operation: widget.operation,
    ...(widget.targetField !== undefined ? { targetField: widget.targetField } : {}),
    ...(widget.filterField !== undefined ? { filterField: widget.filterField } : {}),
    ...(widget.filterOperator !== undefined ? { filterOperator: widget.filterOperator } : {}),
    ...(widget.filterValue !== undefined ? { filterValue: widget.filterValue } : {}),
    ...(widget.xAxisField !== undefined ? { xAxisField: widget.xAxisField } : {}),
    ...(widget.filters !== undefined ? { filters: widget.filters } : {}),
    ...(widget.chartLimit !== undefined ? { chartLimit: widget.chartLimit } : {}),
    ...(widget.dateFrom !== undefined ? { dateFrom: widget.dateFrom } : {}),
    ...(widget.dateTo !== undefined ? { dateTo: widget.dateTo } : {}),
  };
}

/**
 * Server-side finance widget aggregates (`POST /api/finance/widget-aggregates`).
 * Used by dashboard custom cards instead of paging `finance_invoices` to the client
 * and reducing there — the list endpoint caps at `maxPageSize`, so a client-side
 * sum/count/percentage over the page silently truncates beyond 100 invoices.
 */
export function useFinanceWidgetAggregates(
  widgets: FinanceWidgetAggregateWidgetInput[],
  options?: { enabled?: boolean },
) {
  const { isAuthenticated } = useAuth();
  const enabled = options?.enabled ?? true;

  const { queries, querySignature } = useMemo(() => {
    const resolvedQueries = widgets
      .filter(
        (widget) =>
          widget.collection === "finance_invoices" &&
          typeof widget.id === "string" &&
          widget.id.length > 0 &&
          VALID_OPERATIONS.has(widget.operation),
      )
      .map(toFinanceWidgetQuery);

    const signature = JSON.stringify(
      [...resolvedQueries]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((query) => ({
          id: query.id,
          target: query.targetField,
          filter: query.filterValue,
          filterOperator: query.filterOperator,
          xAxis: query.xAxisField,
        })),
    );

    return { queries: resolvedQueries, querySignature: signature };
  }, [widgets]);

  const query = useQuery({
    queryKey: [...FINANCE_WIDGET_AGGREGATES_QUERY_KEY, querySignature] as const,
    queryFn: async ({ signal }) =>
      fetchWidgetAggregatesBatched(queries, (batch) =>
        apiContract.finance.widgetAggregates({
          body: { widgets: batch },
          fetchOptions: { signal },
        }),
      ),
    enabled: isAuthenticated && enabled && queries.length > 0,
    staleTime: 30_000,
  });

  return { ...query, data: query.data ?? {} };
}
