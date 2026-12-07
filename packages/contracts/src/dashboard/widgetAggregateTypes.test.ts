import { describe, expect, it } from "vitest";
import { groupIdenticalWidgetQueries } from "./widgetAggregateTypes.js";

describe("groupIdenticalWidgetQueries", () => {
  it("groups queries that differ only by id", () => {
    const groups = groupIdenticalWidgetQueries([
      { id: "a", operation: "count", xAxisField: "status" },
      { id: "b", operation: "count", xAxisField: "status" },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].map((query) => query.id)).toEqual(["a", "b"]);
  });

  it("keeps queries with different filters apart", () => {
    const groups = groupIdenticalWidgetQueries([
      { id: "a", operation: "count", filterField: "status", filterValue: "active" },
      { id: "b", operation: "count", filterField: "status", filterValue: "closed" },
    ]);
    expect(groups).toHaveLength(2);
  });

  it("ignores object key order when comparing", () => {
    const groups = groupIdenticalWidgetQueries([
      { id: "a", filters: [{ field: "status", operator: "equals", value: "active" }] },
      { id: "b", filters: [{ value: "active", operator: "equals", field: "status" }] },
    ]);
    expect(groups).toHaveLength(1);
  });
});
