import { beforeEach, describe, expect, it, vi } from "vitest";

const readFinanceWidgetAggregate = vi.hoisted(() => vi.fn());

vi.mock("./widgetAggregateReaders", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./widgetAggregateReaders")>();
  return { ...actual, readFinanceWidgetAggregate };
});

import { computeCustomCard } from "./reportCustomCardCompute";
import type { CustomCard } from "./reportCollectionTypes";

function financeCard(overrides: Partial<CustomCard> = {}): CustomCard {
  return {
    id: "w-finance",
    title: "Unpaid",
    collection: "finance_invoices",
    operation: "sum",
    targetField: "finalAmt",
    color: "emerald",
    icon: undefined,
    subTextType: "dynamic",
    trend: 0,
    ...overrides,
  } as CustomCard;
}

const t = (key: string, params?: Record<string, string | number>) =>
  params
    ? `${key}(${Object.entries(params)
        .map(([k, v]) => `${k}=${v}`)
        .join(",")})`
    : key;

describe("computeCustomCard — finance server aggregate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the server aggregate value and matched count for finance cards", () => {
    readFinanceWidgetAggregate.mockReturnValue({
      value: 99_999,
      totalCount: 250,
      matchedCount: 40,
      chartData: [],
    });

    const result = computeCustomCard(financeCard(), {} as never, t as never);

    expect(readFinanceWidgetAggregate).toHaveBeenCalledWith("w-finance");
    expect(result.value).toEqual(expect.any(String));
    expect(result.sub).toContain("matched=40");
    expect(result.sub).toContain("total=250");
  });

  it("falls back to the client reduce when no finance aggregate is cached", () => {
    readFinanceWidgetAggregate.mockReturnValue(undefined);

    const collections = {
      finance_invoices: [
        { finalAmt: 100, status: "pending" },
        { finalAmt: 200, status: "pending" },
      ],
    };

    const result = computeCustomCard(
      financeCard({ filterField: "status", filterOperator: "equals", filterValue: "pending" }),
      collections as never,
      t as never,
    );

    expect(readFinanceWidgetAggregate).toHaveBeenCalledWith("w-finance");
    // The client reduce path still produces a formatted value.
    expect(result.value).toEqual(expect.any(String));
  });
});
