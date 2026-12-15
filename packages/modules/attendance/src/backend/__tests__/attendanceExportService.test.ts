import { describe, expect, it, vi } from "vitest";

const mockListAttendancePage = vi.fn();

vi.mock("../repository/attendanceRepositoryAdapter.js", () => ({
  attendanceRepository: {
    listAttendancePage: (...args: unknown[]) => mockListAttendancePage(...args),
    findAttendanceRecordsByIds: vi.fn(),
  },
}));

vi.mock("@mms/be-core/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/http")>()),
  getRequestTenant: () => "demo",
}));

import { buildAttendanceCsvExport } from "../services/attendanceExportService.js";

const record = {
  id: "attendance-1",
  classId: "class-1",
  date: "2026-09-02",
  studentId: "student-1",
  studentName: "Ali",
  rollNo: "R-1",
  status: "present",
  timeIn: "08:00",
  timeOut: "12:00",
  notes: "On time",
  markedBy: "user-1",
  sectionId: "section-1",
};

describe("attendance CSV export", () => {
  it("uses manifest headers and ignores client-supplied labels", async () => {
    mockListAttendancePage.mockResolvedValue({ records: [record], hasMore: false });

    const result = await buildAttendanceCsvExport(
      {},
      { viewerRole: "admin", columns: [{ id: "date", label: "Injected Header" }] },
    );

    expect(result.csv).toContain("Attendance Date");
    expect(result.csv).not.toContain("Injected Header");
  });

  it("exports the manifest's record-projection columns", async () => {
    mockListAttendancePage.mockResolvedValue({ records: [record], hasMore: false });

    const result = await buildAttendanceCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [
          { id: "studentName", label: "Student" },
          { id: "classId", label: "Class" },
          { id: "markedBy", label: "Marked By" },
        ],
      },
    );

    expect(result.csv.split("\n")[0]).toContain("Student");
    expect(result.csv).toContain("Ali");
    expect(result.csv).toContain("class-1");
    expect(result.csv).toContain("user-1");
  });
});
