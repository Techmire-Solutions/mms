import { describe, expect, it } from "vitest";
import { widgetAggregatesBodySchema } from "@mms/contracts";
import { toFinanceWidgetQuery } from "./useFinanceWidgetAggregates";

describe("toFinanceWidgetQuery", () => {
  it("strips CustomWidget UI metadata so payload passes strict widgetAggregatesBodySchema", () => {
    const customWidget = {
      id: "fin-widget-1",
      title: "Total Revenue",
      category: "finance",
      collection: "finance_invoices",
      widgetType: "card",
      color: "emerald",
      isPinnedToDashboard: true,
      operation: "sum" as const,
      targetField: "totalAmount",
      filterField: "status",
      filterOperator: "equals" as const,
      filterValue: "paid",
    };

    const query = toFinanceWidgetQuery(customWidget);
    const parsed = widgetAggregatesBodySchema.safeParse({ widgets: [query] });

    expect(parsed.success).toBe(true);
    expect(Object.keys(query).sort()).toEqual([
      "filterField",
      "filterOperator",
      "filterValue",
      "id",
      "operation",
      "targetField",
    ]);
  });
});
