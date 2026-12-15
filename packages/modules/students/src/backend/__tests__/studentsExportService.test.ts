import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadStudentFieldConfig: vi.fn(),
  loadStudentsByIds: vi.fn(),
  loadStudentsPage: vi.fn(),
}));

vi.mock("../use-cases/studentConfigService.js", () => ({
  loadStudentFieldConfig: (...args: unknown[]) => mocks.loadStudentFieldConfig(...args),
}));

vi.mock("../use-cases/studentUseCases.js", () => ({
  loadStudentsByIds: (...args: unknown[]) => mocks.loadStudentsByIds(...args),
  loadStudentsPage: (...args: unknown[]) => mocks.loadStudentsPage(...args),
}));

import { buildStudentsCsvExport } from "../services/studentsExportService.js";

const student = {
  id: "stu-1",
  contactId: "contact-1",
  name: "Ali Khan",
  grNumber: "GR-1",
  status: "active",
  cnic: "12345-1234567-1",
  notes: "Private teacher note",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadStudentFieldConfig.mockResolvedValue(null);
  mocks.loadStudentsPage.mockResolvedValue({ students: [student], hasMore: false });
});

describe("students CSV export PII parity", () => {
  it("masks CNIC for a teacher export", async () => {
    const result = await buildStudentsCsvExport(
      {},
      {
        viewerRole: "teacher",
        columns: [
          { id: "cnic", label: "CNIC" },
          { id: "notes", label: "Notes" },
        ],
      },
    );

    expect(result.csv).toContain("***");
    expect(result.csv).not.toContain("12345-1234567-1");
    expect(result.csv).toContain("Private teacher note");
  });

  it("keeps full CNIC and notes for an admin export", async () => {
    const result = await buildStudentsCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [
          { id: "cnic", label: "CNIC" },
          { id: "notes", label: "Notes" },
        ],
      },
    );

    expect(result.csv).toContain("12345-1234567-1");
    expect(result.csv).toContain("Private teacher note");
  });

  it("applies the sanitizer to buffered JSON exports too", async () => {
    const result = await buildStudentsCsvExport(
      {},
      {
        viewerRole: "teacher",
        format: "json",
        columns: [
          { id: "cnic", label: "CNIC" },
          { id: "notes", label: "Notes" },
        ],
      },
    );

    expect(result.content).toContain("***");
    expect(result.content).not.toContain("12345-1234567-1");
    expect(result.content).toContain("Private teacher note");
  });

  it("omits notes and masks CNIC for a role without notes clearance", async () => {
    const result = await buildStudentsCsvExport(
      {},
      {
        viewerRole: "viewer",
        columns: [
          { id: "cnic", label: "CNIC" },
          { id: "notes", label: "Notes" },
        ],
      },
    );

    expect(result.csv).toContain("***");
    expect(result.csv).not.toContain("Private teacher note");
    expect(result.csv.toLowerCase()).not.toContain("notes");
  });
});
