import { describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { contacts } from "@mms/db/schema";
import { runListPage } from "../repository/listPageHelper.js";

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

describe("runListPage window count", () => {
  it("derives total from the page query instead of a second count scan", async () => {
    const capture: Record<string, unknown> = {};
    const select = vi.fn(() => windowBuilder([{ id: "c-1", __listTotal: 25 }], capture));
    const tx = { select } as never;

    const page = await runListPage(tx, contacts, {
      conditions: [sql`true`],
      orderBy: sql`"id" asc`,
      page: 2,
      limit: 10,
      rowMapper: (row: { id: string; __listTotal?: number }) => row,
    });

    expect(select).toHaveBeenCalledTimes(1);
    expect(page.total).toBe(25);
    expect(page.hasMore).toBe(true);
    expect(capture.offset).toBe(10);
    expect(page.items[0]).toEqual({ id: "c-1" });
  });
});
