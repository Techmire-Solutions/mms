import { describe, expect, it } from "vitest";
import {
  mergeCustomEnrollmentExportColumns,
  type EnrollmentExportColumn,
} from "../enrollments/enrollmentsExportUtils.js";
import {
  enrollmentsTransferSchema,
  type EnrollmentTransferEntity,
} from "../dataTransfer/schemas/enrollmentsTransferSchema.js";

describe("enrollments transfer export", () => {
  const sampleEnrollment: EnrollmentTransferEntity = {
    studentName: "Ahmad Raza",
    studentId: "stu-101",
    sessionName: "Spring 2026 Hifz",
    sessionId: "sess-2026",
    className: "Grade 1 Hifz",
    classId: "cls-1",
    enrolledDate: "2026-02-15",
    baseFee: 4000,
    discountType: "need_based",
    discountLabel: "Need-based concession",
    discountPct: 25,
    discountAmt: 1000,
    finalFee: 3000,
    status: "confirmed",
    paymentStatus: "paid",
    invoiceId: "inv-999",
    notes: "Approved by principal",
    timelineCount: "2",
    timelineSummary: "enrolled; payment_received",
  };

  it("exposes the full financial and timeline projection", () => {
    const ids = enrollmentsTransferSchema.exportColumns.map((column) => column.id);
    expect(ids).toContain("studentName");
    expect(ids).toContain("studentId");
    expect(ids).toContain("sessionName");
    expect(ids).toContain("sessionId");
    expect(ids).toContain("className");
    expect(ids).toContain("classId");
    expect(ids).toContain("baseFee");
    expect(ids).toContain("discountType");
    expect(ids).toContain("discountLabel");
    expect(ids).toContain("discountPct");
    expect(ids).toContain("discountAmt");
    expect(ids).toContain("finalFee");
    expect(ids).toContain("invoiceId");
    expect(ids).toContain("timelineCount");
    expect(ids).toContain("timelineSummary");
    expect(ids).toContain("notes");
    expect(ids).not.toContain("createdAt");
    expect(ids).not.toContain("updatedAt");
  });

  it("extracts the projected values from the same entity", () => {
    expect(enrollmentsTransferSchema.extractCell(sampleEnrollment, "studentName")).toBe(
      "Ahmad Raza",
    );
    expect(enrollmentsTransferSchema.extractCell(sampleEnrollment, "classId")).toBe("cls-1");
    expect(enrollmentsTransferSchema.extractCell(sampleEnrollment, "baseFee")).toBe("4000");
    expect(enrollmentsTransferSchema.extractCell(sampleEnrollment, "discountAmt")).toBe("1000");
    expect(enrollmentsTransferSchema.extractCell(sampleEnrollment, "timelineCount")).toBe("2");
    expect(enrollmentsTransferSchema.extractCell(sampleEnrollment, "invoiceId")).toBe("inv-999");
  });

  it("merges custom columns into the picker list", () => {
    const columns: EnrollmentExportColumn[] = [{ id: "studentName", label: "Student" }];
    const merged = mergeCustomEnrollmentExportColumns(columns, [
      { id: "customSponsor", label: "Sponsor Name" },
    ]);
    expect(merged.some((column) => column.id === "customSponsor")).toBe(true);
  });
});
