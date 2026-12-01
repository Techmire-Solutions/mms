import { beforeEach, describe, expect, it, vi } from "vitest";

const readFinanceWidgetAggregate = vi.hoisted(() => vi.fn());

vi.mock("./widgetAggregateReaders", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./widgetAggregateReaders")>();
  return { ...actual, readFinanceWidgetAggregate };
});

import { computeWidgetSingleValue } from "./widgetValueCompute";
import type { CustomWidget } from "./pinnedWidgetTypes";

function financeWidget(overrides: Partial<CustomWidget> = {}): CustomWidget {
  return {
    id: "w-finance-sum",
    title: "Unpaid",
    category: "finance",
    collection: "finance_invoices",
    operation: "sum",
    targetField: "finalAmt",
    color: "emerald",
    isPinnedToDashboard: true,
    ...overrides,
  } as CustomWidget;
}

describe("computeWidgetSingleValue — finance server aggregate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the server widget aggregate for finance_invoices instead of the 100-row page", () => {
    readFinanceWidgetAggregate.mockReturnValue({ value: 99_999, totalCount: 250, chartData: [] });

    const result = computeWidgetSingleValue(financeWidget(), {} as never);

    expect(readFinanceWidgetAggregate).toHaveBeenCalledWith("w-finance-sum");
    expect(result.value).toBe(99_999);
    expect(result.totalCount).toBe(250);
  });

  it("falls back to the client reduce when no server aggregate is cached", () => {
    readFinanceWidgetAggregate.mockReturnValue(undefined);

    const collections = {
      finance_invoices: [
        { finalAmt: 100, status: "pending" },
        { finalAmt: 200, status: "pending" },
      ],
    } as never;

    const result = computeWidgetSingleValue(
      financeWidget({
        filterField: "status",
        filterOperator: "equals",
        filterValue: "pending",
      }),
      collections,
    );

    expect(result.value).toBe(300);
    expect(result.totalCount).toBe(2);
  });
});
