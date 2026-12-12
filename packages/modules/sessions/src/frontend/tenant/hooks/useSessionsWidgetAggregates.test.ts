import { describe, expect, it } from "vitest";
import type { SessionsWidgetQuery } from "@mms/contracts";
import { sessionWidgetAggregatesSignature } from "./useSessions";

/**
 * The widget-aggregate cache key must describe the widget *query*, not just which widget asked.
 *
 * The endpoint's response is a map keyed by widget id, so when the key ignored the filter/operation
 * a re-edited widget returned its previous definition's cached aggregate for `staleTime` (30 s) —
 * and the stale value was indistinguishable from a fresh one because it arrived under the same id.
 *
 * Regression: the 2026-12-11 audit recorded this as fixed (finding 23) but only the id was ever
 * joined into the key.
 */

const base: SessionsWidgetQuery = {
  id: "w1",
  operation: "count",
  targetField: undefined,
  filterField: undefined,
  filterOperator: undefined,
  filterValue: undefined,
  xAxisField: undefined,
};

describe("sessionWidgetAggregatesSignature", () => {
  it("changes when a widget's filter changes", () => {
    const before = sessionWidgetAggregatesSignature([base]);
    const after = sessionWidgetAggregatesSignature([
      { ...base, filterField: "status", filterOperator: "equals", filterValue: "open" },
    ]);
    expect(after).not.toBe(before);
  });

  it("changes when the operation or target field changes", () => {
    const count = sessionWidgetAggregatesSignature([base]);
    expect(sessionWidgetAggregatesSignature([{ ...base, operation: "sum" }])).not.toBe(count);
    expect(sessionWidgetAggregatesSignature([{ ...base, targetField: "baseFee" }])).not.toBe(count);
    expect(sessionWidgetAggregatesSignature([{ ...base, xAxisField: "status" }])).not.toBe(count);
  });

  it("is stable for the same query set regardless of input order", () => {
    const a: SessionsWidgetQuery = { ...base, id: "a" };
    const b: SessionsWidgetQuery = { ...base, id: "b", filterValue: "x" };
    expect(sessionWidgetAggregatesSignature([a, b])).toBe(sessionWidgetAggregatesSignature([b, a]));
  });

  it("still distinguishes different widget sets", () => {
    expect(sessionWidgetAggregatesSignature([base])).not.toBe(
      sessionWidgetAggregatesSignature([{ ...base, id: "w2" }]),
    );
  });

  it("keys on the query even when the id is unchanged (the regression)", () => {
    // Same id, edited filter — the previous implementation produced an identical key here.
    const first = sessionWidgetAggregatesSignature([
      { ...base, filterField: "type", filterOperator: "equals", filterValue: "hifz" },
    ]);
    const second = sessionWidgetAggregatesSignature([
      { ...base, filterField: "type", filterOperator: "equals", filterValue: "nazira" },
    ]);
    expect(first).not.toBe(second);
  });
});
