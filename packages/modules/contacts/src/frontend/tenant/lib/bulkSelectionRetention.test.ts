import { describe, expect, it } from "vitest";
import { retainSelectionOnFailure } from "./bulkSelectionRetention.js";

describe("retainSelectionOnFailure", () => {
  it("clears the selection when the whole batch succeeded", () => {
    expect(retainSelectionOnFailure(["c-1", "c-2"], { failed: 0, failedIds: [] })).toEqual([]);
  });

  it("keeps only the rows the server identified as blocked", () => {
    expect(
      retainSelectionOnFailure(["c-1", "c-2", "c-3"], {
        failed: 2,
        failedIds: ["c-2", "c-3"],
      }),
    ).toEqual(["c-2", "c-3"]);
  });

  it("compares numeric selections against the server's string ids", () => {
    expect(
      retainSelectionOnFailure<number | string>([1, "2", 3], {
        failed: 2,
        failedIds: ["2", "3"],
      }),
    ).toEqual(["2", 3]);
  });

  it("keeps the whole selection when the request outcome is unknown", () => {
    expect(
      retainSelectionOnFailure(["c-1", "c-2"], { failed: 0, failedIds: [], unknown: true }),
    ).toEqual(["c-1", "c-2"]);
  });

  it("keeps the whole selection when failures carry no ids", () => {
    expect(retainSelectionOnFailure(["c-1", "c-2"], { failed: 2, failedIds: [] })).toEqual([
      "c-1",
      "c-2",
    ]);
  });

  it("keeps the whole selection when the server under-reports failed ids", () => {
    // 3 failed, but only one was named: the other two cannot be re-selected safely.
    expect(
      retainSelectionOnFailure(["c-1", "c-2", "c-3"], { failed: 3, failedIds: ["c-2"] }),
    ).toEqual(["c-1", "c-2", "c-3"]);
  });
});
