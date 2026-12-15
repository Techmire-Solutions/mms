import { describe, expect, it } from "vitest";
import { academicCalendarImportRowSchema } from "../attendance/academicCalendarTypes.js";
import { academicCalendarTransferSchema } from "../dataTransfer/schemas/academicCalendarTransferSchema.js";

const baseRow = {
  title: "Eid al-Fitr Holiday",
  kind: "holiday",
  startOn: "2026-03-20",
  endOn: "2026-03-21",
};

describe("academic calendar import schema", () => {
  it("defaults scope to workspace and rejects system metadata keys", () => {
    const parsed = academicCalendarTransferSchema.importRowSchema.safeParse(baseRow);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.scope).toBe("workspace");
    }
    expect(academicCalendarImportRowSchema.safeParse({ ...baseRow, id: "event-1" }).success).toBe(
      false,
    );
  });

  it("uses the manifest row schema as the contract row schema", () => {
    expect(academicCalendarImportRowSchema).toBe(academicCalendarTransferSchema.importRowSchema);
  });

  it("rejects missing required fields, unknown keys, and invalid values", () => {
    expect(academicCalendarTransferSchema.importRowSchema.safeParse({ title: "Eid" }).success).toBe(
      false,
    );
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({ ...baseRow, unknown: "value" })
        .success,
    ).toBe(false);
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({ ...baseRow, kind: "meeting" })
        .success,
    ).toBe(false);
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({
        ...baseRow,
        startOn: "2026-13-40",
      }).success,
    ).toBe(false);
  });

  it("enforces date order and scope references", () => {
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({
        ...baseRow,
        endOn: "2026-03-19",
      }).success,
    ).toBe(false);
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({
        ...baseRow,
        scope: "session",
      }).success,
    ).toBe(false);
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({
        ...baseRow,
        scope: "class",
      }).success,
    ).toBe(false);
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({
        ...baseRow,
        scope: "section",
        sessionId: "session-1",
        classId: "class-1",
      }).success,
    ).toBe(false);
  });

  it("accepts fully scoped references", () => {
    expect(
      academicCalendarTransferSchema.importRowSchema.safeParse({
        ...baseRow,
        scope: "section",
        sessionId: "session-1",
        classId: "class-1",
        sectionId: "section-1",
        notes: "Staff development day",
      }).success,
    ).toBe(true);
  });
});
