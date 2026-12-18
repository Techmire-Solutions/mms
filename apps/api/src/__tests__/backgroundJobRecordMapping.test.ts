import { describe, expect, it } from "vitest";
import { rowToJobRecord } from "../db/repositories/backgroundJobQueryRepository.js";

describe("rowToJobRecord date and payload mapping resilience", () => {
  it("correctly maps standard Date objects", () => {
    const row = {
      id: "job-1",
      moduleId: "contacts",
      kind: "export",
      status: "completed",
      label: "Export Contacts",
      hasDownload: true,
      progressCurrent: 10,
      progressTotal: 10,
      error: null,
      errors: null,
      createdAt: new Date("2026-06-01T12:00:00.000Z"),
      completedAt: new Date("2026-06-01T12:01:00.000Z"),
    };

    const record = rowToJobRecord(row as never);
    expect(record.id).toBe("job-1");
    expect(record.createdAt).toBe("2026-06-01T12:00:00.000Z");
    expect(record.completedAt).toBe("2026-06-01T12:01:00.000Z");
    expect(record.hasDownload).toBe(true);
    expect(record.progress).toEqual({ current: 10, total: 10 });
  });

  it("safely handles ISO string dates without throwing .toISOString is not a function", () => {
    const row = {
      id: "job-2",
      moduleId: "examinations",
      kind: "marks-import",
      status: "running",
      label: "Importing Marks",
      hasDownload: false,
      progressCurrent: 5,
      progressTotal: 20,
      error: null,
      errors: null,
      createdAt: "2026-06-02T10:00:00.000Z" as unknown as Date,
      completedAt: "2026-06-02T10:05:00.000Z" as unknown as Date,
    };

    const record = rowToJobRecord(row as never);
    expect(record.createdAt).toBe("2026-06-02T10:00:00.000Z");
    expect(record.completedAt).toBe("2026-06-02T10:05:00.000Z");
  });

  it("maps a cancellation request timestamp for a running job", () => {
    const record = rowToJobRecord({
      id: "job-5",
      moduleId: "students",
      kind: "export",
      status: "running",
      label: "Export",
      hasDownload: false,
      cancelRequestedAt: new Date("2026-06-03T09:00:00.000Z"),
      createdAt: new Date("2026-06-03T08:00:00.000Z"),
      completedAt: null,
    } as never);

    expect(record.cancelRequestedAt).toBe("2026-06-03T09:00:00.000Z");
    expect(record.status).toBe("running");
  });

  it("safely handles invalid Date instances without throwing RangeError", () => {
    const row = {
      id: "job-3",
      moduleId: "messaging",
      kind: "campaign-dispatch",
      status: "failed",
      label: "Dispatch Campaign",
      hasDownload: false,
      progressCurrent: null,
      progressTotal: null,
      error: "Gateway timeout",
      errors: [{ row: 1, reason: "Invalid phone number" }],
      createdAt: new Date("invalid-date"),
      completedAt: new Date("invalid-date"),
    };

    const record = rowToJobRecord(row as never);
    expect(typeof record.createdAt).toBe("string");
    expect(record.createdAt.length).toBeGreaterThan(0);
    expect(record.completedAt).toBeUndefined();
    expect(record.errors).toEqual([{ row: 1, reason: "Invalid phone number" }]);
  });

  it("safely handles null/undefined createdAt and completedAt", () => {
    const row = {
      id: "job-4",
      moduleId: "students",
      kind: "bulk-admit",
      status: "pending",
      label: "Admit Students",
      hasDownload: null,
      progressCurrent: null,
      progressTotal: null,
      error: null,
      errors: null,
      createdAt: null as unknown as Date,
      completedAt: null,
    };

    const record = rowToJobRecord(row as never);
    expect(typeof record.createdAt).toBe("string");
    expect(record.completedAt).toBeUndefined();
    expect(record.hasDownload).toBe(false);
  });

  it("given stored import counts, should expose added and updated on the record", () => {
    // Arrange
    const row = {
      id: "job-5",
      moduleId: "contacts",
      kind: "import",
      status: "completed",
      label: "Imported 100 contacts (100 updated)",
      progressCurrent: 100,
      progressTotal: 100,
      addedCount: 0,
      updatedCount: 100,
      createdAt: new Date("2026-06-01T12:00:00.000Z"),
    };

    // Act
    const record = rowToJobRecord(row as never);

    // Assert
    expect(record.addedCount).toBe(0);
    expect(record.updatedCount).toBe(100);
  });

  it("given a job without import counts, should leave them off the record", () => {
    // Arrange
    const row = {
      id: "job-6",
      moduleId: "contacts",
      kind: "export",
      status: "completed",
      label: "x",
      addedCount: null,
      updatedCount: null,
      createdAt: new Date("2026-06-01T12:00:00.000Z"),
    };

    // Act
    const record = rowToJobRecord(row as never);

    // Assert
    expect("addedCount" in record).toBe(false);
    expect("updatedCount" in record).toBe(false);
  });
});
