import { describe, expect, it, vi } from "vitest";
import type { PlatformContactCreateInput } from "@mms/contracts";
import { importContactRows } from "./importContactRows";

const row = (name: string): PlatformContactCreateInput =>
  ({ name, kind: "external" }) as PlatformContactCreateInput;

describe("importContactRows", () => {
  it("imports every row when all succeed", async () => {
    const create = vi.fn().mockResolvedValue(undefined);
    const result = await importContactRows([row("A"), row("B")], create);

    expect(result.imported).toBe(2);
    expect(result.failures).toEqual([]);
    expect(result.remaining).toEqual([]);
  });

  it("keeps failed rows for retry and reports their file row numbers", async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("duplicate contact"))
      .mockResolvedValueOnce(undefined);
    const rows = [row("A"), row("B"), row("C")];

    const result = await importContactRows(rows, create);

    expect(result.imported).toBe(2);
    expect(result.failures).toEqual([
      expect.objectContaining({ row: 2, error: "duplicate contact", input: rows[1] }),
    ]);
    expect(result.remaining).toEqual([rows[1]]);
  });

  it("reports an all-failure batch without counting any import", async () => {
    const create = vi.fn().mockRejectedValue(new Error("server down"));
    const rows = [row("A"), row("B")];

    const result = await importContactRows(rows, create);

    expect(result.imported).toBe(0);
    expect(result.failures).toHaveLength(2);
    expect(result.remaining).toEqual(rows);
  });
});
