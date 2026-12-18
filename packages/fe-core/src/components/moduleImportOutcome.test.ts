import { describe, expect, it } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";
import { summarizeModuleImportOutcome } from "./moduleImportOutcome";

function job(partial: Partial<BackgroundJobRecord>): BackgroundJobRecord {
  return {
    id: "job-1",
    moduleId: "contacts",
    kind: "import",
    status: "completed",
    label: "Imported 53 of 63 contacts (10 failed)",
    createdAt: "2026-12-15T00:00:00.000Z",
    ...partial,
  };
}

describe("summarizeModuleImportOutcome", () => {
  it("counts rows the file check skipped together with server failures", () => {
    const fileRowErrors = Array.from({ length: 21 }, (_, index) => ({
      row: 65 + index,
      error: "Missing required field: Full Name",
    }));
    const serverErrors = Array.from({ length: 10 }, (_, index) => ({
      row: 2 + index,
      reason: "Email already belongs to another contact",
    }));
    const outcome = summarizeModuleImportOutcome(
      job({ progress: { current: 53, total: 63 }, errors: serverErrors }),
      fileRowErrors,
    );

    expect(outcome).toMatchObject({ imported: 53, total: 84, failed: 31, skipped: 21 });
    expect(outcome?.issues).toHaveLength(31);
    expect(outcome?.issues[0]?.row).toBe(2);
    expect(outcome?.issues.at(-1)?.row).toBe(85);
    expect(outcome?.undetailed).toBe(0);
  });

  it("reports failed rows that came back without a reason instead of hiding them", () => {
    const outcome = summarizeModuleImportOutcome(job({ progress: { current: 45, total: 64 } }), []);
    expect(outcome).toMatchObject({ failed: 19, undetailed: 19, issues: [] });
  });

  it("ignores file-level (row 0) messages and duplicate issues", () => {
    const outcome = summarizeModuleImportOutcome(
      job({
        progress: { current: 1, total: 2 },
        errors: [
          { row: 3, reason: "bad" },
          { row: 3, reason: "bad" },
        ],
      }),
      [{ row: 0, error: "Only the first worksheet is imported" }],
    );
    expect(outcome).toMatchObject({ total: 2, failed: 1, skipped: 0, undetailed: 0 });
    expect(outcome?.issues).toEqual([{ row: 3, reason: "bad" }]);
  });

  it("given a re-import of existing records, should report them as updated, not added", () => {
    // Arrange
    const reimport = job({
      progress: { current: 100, total: 100 },
      addedCount: 0,
      updatedCount: 100,
    });

    // Act
    const outcome = summarizeModuleImportOutcome(reimport, []);

    // Assert
    expect(outcome).toMatchObject({ imported: 100, added: 0, updated: 100, failed: 0 });
  });

  it("given a job that does not report added and updated counts, should leave them unset", () => {
    // Act
    const outcome = summarizeModuleImportOutcome(job({ progress: { current: 5, total: 5 } }), []);

    // Assert
    expect(outcome?.added).toBeUndefined();
    expect(outcome?.updated).toBeUndefined();
  });
});
