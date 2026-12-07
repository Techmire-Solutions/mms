import { describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { workspaces } from "./schema.js";
import { runListPage } from "./listPageHelper.js";

function windowBuilder(result: unknown[], capture: Record<string, unknown>) {
  const builder: Record<string, unknown> = {
    from: () => builder,
    where: () => builder,
    orderBy: (clause: unknown) => {
      capture.orderBy = clause;
      return builder;
    },
    limit: (value: number) => {
      capture.limit = value;
      return builder;
    },
    offset: (value: number) => {
      capture.offset = value;
      return builder;
    },
    then: (resolve: (value: unknown[]) => void) => resolve(result),
  };
  return builder;
}

describe("runListPage window count (shared db helper)", () => {
  it("derives total from the page query instead of a second count scan", async () => {
    const capture: Record<string, unknown> = {};
    const select = vi.fn(() => windowBuilder([{ id: "w-1", __listTotal: 42 }], capture));
    const tx = { select } as never;

    const page = await runListPage(tx, workspaces, {
      conditions: [sql`true`],
      orderBy: sql`"id" asc`,
      page: 3,
      limit: 20,
      rowMapper: (row: { id: string; __listTotal?: number }) => row,
    });

    expect(select).toHaveBeenCalledTimes(1);
    expect(page.total).toBe(42);
    expect(page.hasMore).toBe(false);
    expect(capture.offset).toBe(40);
    expect(page.items[0]).toEqual({ id: "w-1" });
  });
});
