import { describe, expect, it } from "vitest";
import { resolveDirectoryPageClamp } from "./directoryPageClamp.js";

describe("resolveDirectoryPageClamp", () => {
  it("leaves a page that still has rows alone", () => {
    expect(resolveDirectoryPageClamp({ page: 3, rowCount: 1, total: 51, limit: 25 })).toBeNull();
  });

  it("leaves page 1 alone even when the directory is empty", () => {
    expect(resolveDirectoryPageClamp({ page: 1, rowCount: 0, total: 0, limit: 25 })).toBeNull();
  });

  it("falls back to the last page with rows when the current page emptied", () => {
    // 51 rows, 25 per page → page 3 held the 51st row; after deleting it page 3 is empty.
    expect(resolveDirectoryPageClamp({ page: 3, rowCount: 0, total: 50, limit: 25 })).toBe(2);
  });

  it("sends the directory back to page 1 when every row is gone", () => {
    expect(resolveDirectoryPageClamp({ page: 4, rowCount: 0, total: 0, limit: 25 })).toBe(1);
  });

  it("does not oscillate while the clamped page refetches", () => {
    // Page 2 is the new last page — it is in range, so no further clamp is requested.
    expect(resolveDirectoryPageClamp({ page: 2, rowCount: 0, total: 50, limit: 25 })).toBeNull();
  });

  it("ignores a non-positive page size instead of dividing by zero", () => {
    expect(resolveDirectoryPageClamp({ page: 2, rowCount: 0, total: 10, limit: 0 })).toBe(10);
  });

  it("ignores non-finite totals", () => {
    expect(
      resolveDirectoryPageClamp({ page: 2, rowCount: 0, total: Number.NaN, limit: 25 }),
    ).toBeNull();
  });
});
