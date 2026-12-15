import { describe, expect, it } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";
import { mergeRejectedImportRows } from "./mergeRejectedImportRows";

const job: BackgroundJobRecord = {
  id: "job-1",
  moduleId: "contacts",
  kind: "import",
  status: "completed",
  label: "Imported 8 contacts",
  hasDownload: false,
  createdAt: "2026-12-15T00:00:00.000Z",
  progress: { current: 8, total: 8 },
};

describe("mergeRejectedImportRows", () => {
  it("keeps the job unchanged when nothing was rejected", () => {
    expect(mergeRejectedImportRows(job, undefined)).toBe(job);
    expect(mergeRejectedImportRows(job, [])).toBe(job);
  });

  it("adds rejected rows the job did not report, in sheet order", () => {
    const merged = mergeRejectedImportRows(job, [
      { row: 9, reason: "Ali: firstName: Required" },
      { row: 3, reason: "Sara: phones.0.number: Invalid" },
    ]);
    expect(merged.errors).toEqual([
      { row: 3, reason: "Sara: phones.0.number: Invalid" },
      { row: 9, reason: "Ali: firstName: Required" },
    ]);
  });

  it("does not repeat a row the worker already explained", () => {
    const withErrors = { ...job, errors: [{ row: 3, reason: "worker reason" }] };
    const merged = mergeRejectedImportRows(withErrors, [
      { row: 3, reason: "route reason" },
      { row: 4, reason: "other" },
    ]);
    expect(merged.errors).toEqual([
      { row: 3, reason: "worker reason" },
      { row: 4, reason: "other" },
    ]);
  });
});
