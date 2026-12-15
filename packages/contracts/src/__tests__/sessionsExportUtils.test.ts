import { describe, expect, it } from "vitest";
import {
  filterSessionExportColumnsForViewer,
  mergeCustomSessionExportColumns,
  type SessionExportColumn,
} from "../sessions/sessionsExportUtils.js";
import {
  sessionsTransferSchema,
  type SessionTransferEntity,
} from "../dataTransfer/schemas/sessionsTransferSchema.js";

describe("sessions transfer export", () => {
  const sampleSession: SessionTransferEntity = {
    name: "Summer Camp 2026",
    type: "summer",
    status: "in_progress",
    startDate: "2026-06-01",
    endDate: "2026-07-31",
    baseFee: 5000,
    currency: "PKR",
    description: "Annual summer hifz intensive camp",
    classes: [
      { name: "Hifz Intensive A", maxStudents: 25, enrolled: 20 },
      { name: "Tajweed Fundamentals", maxStudents: 20, enrolled: 15 },
    ],
    faculty: [
      { facultyId: "fac-1", facultyName: "Qari Usama" },
      { facultyId: "fac-2", facultyName: "Sheikh Abdullah" },
    ],
  };

  it("exposes the computed projection and omits metadata/import-only fields", () => {
    const ids = sessionsTransferSchema.exportColumns.map((column) => column.id);
    expect(ids).toContain("duration");
    expect(ids).toContain("enrolled");
    expect(ids).toContain("capacity");
    expect(ids).toContain("classesCount");
    expect(ids).toContain("classNames");
    expect(ids).toContain("facultyCount");
    expect(ids).toContain("facultyNames");
    expect(ids).not.toContain("notes");
    expect(ids).not.toContain("createdAt");
    expect(ids).not.toContain("updatedAt");
  });

  it("extracts computed class and faculty values from one entity", () => {
    expect(sessionsTransferSchema.extractCell(sampleSession, "duration")).toBe(
      "2026-06-01 → 2026-07-31",
    );
    expect(sessionsTransferSchema.extractCell(sampleSession, "enrolled")).toBe("35");
    expect(sessionsTransferSchema.extractCell(sampleSession, "capacity")).toBe("45");
    expect(sessionsTransferSchema.extractCell(sampleSession, "classesCount")).toBe("2");
    expect(sessionsTransferSchema.extractCell(sampleSession, "classNames")).toBe(
      "Hifz Intensive A; Tajweed Fundamentals",
    );
    expect(sessionsTransferSchema.extractCell(sampleSession, "facultyCount")).toBe("2");
    expect(sessionsTransferSchema.extractCell(sampleSession, "facultyNames")).toBe(
      "Qari Usama; Sheikh Abdullah",
    );
    expect(sessionsTransferSchema.extractCell(sampleSession, "baseFee")).toBe("5000");
  });

  it("filters columns based on field enablement settings", () => {
    const columns: SessionExportColumn[] = [
      { id: "name", label: "Name" },
      { id: "description", label: "Description" },
      { id: "capacity", label: "Capacity" },
    ];
    const settings = {
      fields: {
        description: { enabled: false },
        capacity: { enabled: true },
      },
    };
    const filtered = filterSessionExportColumnsForViewer(columns, settings as never);
    expect(filtered.map((column) => column.id)).toEqual(["name", "capacity"]);
  });

  it("merges tenant-defined custom columns", () => {
    const columns: SessionExportColumn[] = [{ id: "name", label: "Name" }];
    const merged = mergeCustomSessionExportColumns(columns, {
      fields: { location: { label: "Campus Location", enabled: true } },
    } as never);
    expect(merged.some((column) => column.id === "location")).toBe(true);
  });
});
