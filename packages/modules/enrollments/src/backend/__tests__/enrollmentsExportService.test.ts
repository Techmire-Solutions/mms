import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadEnrollmentsPage: vi.fn(),
  loadEnrollmentsByIds: vi.fn(),
}));

vi.mock("../services/enrollmentService.js", () => ({
  loadEnrollmentsPage: (...args: unknown[]) => mocks.loadEnrollmentsPage(...args),
  loadEnrollmentsByIds: (...args: unknown[]) => mocks.loadEnrollmentsByIds(...args),
}));

import { buildEnrollmentsCsvExport } from "../services/enrollmentsExportService.js";

const enrollment = {
  id: "enr-1",
  studentId: "stu-101",
  studentName: "Ahmad Raza",
  sessionId: "sess-2026",
  sessionName: "Spring 2026 Hifz",
  classId: "cls-1",
  className: "Grade 1 Hifz",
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
  timeline: [
    { ts: "2026-02-15T10:00:00Z", event: "enrolled", by: "admin" },
    { ts: "2026-02-16T12:00:00Z", event: "payment_received", by: "cashier" },
  ],
};

describe("enrollments CSV export", () => {
  it("uses manifest headers and ignores client-supplied labels", async () => {
    mocks.loadEnrollmentsPage.mockResolvedValue({ enrollments: [enrollment], hasMore: false });

    const result = await buildEnrollmentsCsvExport(
      {},
      { viewerRole: "admin", columns: [{ id: "studentName", label: "Injected Header" }] },
    );

    expect(result.csv).toContain("Student Name");
    expect(result.csv).not.toContain("Injected Header");
  });

  it("maps financial and timeline export-only columns", async () => {
    mocks.loadEnrollmentsPage.mockResolvedValue({ enrollments: [enrollment], hasMore: false });

    const result = await buildEnrollmentsCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [
          { id: "classId", label: "Class ID" },
          { id: "discountAmt", label: "Discount Amount" },
          { id: "timelineSummary", label: "Timeline Summary" },
        ],
      },
    );

    expect(result.csv).toContain("cls-1");
    expect(result.csv).toContain("1000");
    expect(result.csv).toContain("payment_received");
  });
});
