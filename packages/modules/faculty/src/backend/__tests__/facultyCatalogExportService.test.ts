import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listFacultyDepartments: vi.fn(),
  listFacultyDesignations: vi.fn(),
}));

vi.mock("../repository/db/facultyDepartmentRepository.js", () => ({
  listFacultyDepartments: (...args: unknown[]) => mocks.listFacultyDepartments(...args),
}));

vi.mock("../repository/db/facultyDesignationRepository.js", () => ({
  listFacultyDesignations: (...args: unknown[]) => mocks.listFacultyDesignations(...args),
}));

import {
  facultyDepartmentTransferSchema,
  facultyDesignationTransferSchema,
  localizeTransferColumns,
} from "@mms/contracts";
import {
  buildFacultyDepartmentsCsvExport,
  buildFacultyDesignationsCsvExport,
} from "../services/facultyCatalogExportService.js";

function csvHeader(result: { csv: string }): string {
  return result.csv.split("\n")[0] ?? "";
}

function expectedHeader(
  schema: typeof facultyDepartmentTransferSchema | typeof facultyDesignationTransferSchema,
  language: string,
): string {
  return localizeTransferColumns(schema.exportColumns, language)
    .map((column) => `"${column.label}"`)
    .join(",");
}

describe("faculty catalog CSV export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the department transfer headers in the requested language", async () => {
    mocks.listFacultyDepartments.mockResolvedValue([
      { id: "d1", name: "Hifz", description: "Memorisation", status: "active" },
    ]);

    const result = await buildFacultyDepartmentsCsvExport({}, { language: "ar" }, "demo");

    expect(csvHeader(result)).toBe(expectedHeader(facultyDepartmentTransferSchema, "ar"));
  });

  it("uses the designation transfer headers in the requested language", async () => {
    mocks.listFacultyDesignations.mockResolvedValue([
      {
        id: "d1",
        departmentId: "dept-1",
        departmentName: "Hifz",
        name: "Head of Hifz",
        status: "active",
        assignableRoles: [],
      },
      {
        id: "d2",
        departmentId: "dept-1",
        departmentName: "Hifz",
        name: "Hafiz Teacher",
        parentDesignationId: "d1",
        status: "inactive",
        assignableRoles: [],
      },
    ]);

    const result = await buildFacultyDesignationsCsvExport({}, { language: "ar" }, "demo");

    expect(csvHeader(result)).toBe(expectedHeader(facultyDesignationTransferSchema, "ar"));
    expect(result.csv).toContain("Head of Hifz");
    expect(result.csv).toContain("Hafiz Teacher");
    expect(result.csv).toContain("inactive");
  });
});
