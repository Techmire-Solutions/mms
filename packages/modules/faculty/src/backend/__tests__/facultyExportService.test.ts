import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadFacultyPage: vi.fn(),
  loadFacultyByIds: vi.fn(),
  loadFacultyFieldConfig: vi.fn(),
}));

vi.mock("../services/facultyService.js", () => ({
  loadFacultyPage: (...args: unknown[]) => mocks.loadFacultyPage(...args),
  loadFacultyByIds: (...args: unknown[]) => mocks.loadFacultyByIds(...args),
}));

vi.mock("../use-cases/facultyConfigService.js", () => ({
  loadFacultyFieldConfig: (...args: unknown[]) => mocks.loadFacultyFieldConfig(...args),
}));

import { buildFacultyCsvExport } from "../services/facultyExportService.js";

const faculty = {
  id: "fac-1",
  contactId: "contact-1",
  name: "Ada",
  employeeId: "FAC-1",
  status: "active",
  gender: "female",
  performanceRating: 5,
  department: "Academics",
};

describe("faculty CSV export", () => {
  it("uses manifest headers and ignores client-supplied labels", async () => {
    mocks.loadFacultyFieldConfig.mockResolvedValue(null);
    mocks.loadFacultyPage.mockResolvedValue({ faculty: [faculty], hasMore: false });

    const result = await buildFacultyCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [{ id: "status", label: "Employment status" }],
      },
    );

    expect(result.csv).toContain("Status");
    expect(result.csv).not.toContain("Employment status");
  });

  it("resolves standard export-only columns from the manifest catalog", async () => {
    mocks.loadFacultyFieldConfig.mockResolvedValue(null);
    mocks.loadFacultyPage.mockResolvedValue({ faculty: [faculty], hasMore: false });

    const result = await buildFacultyCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [
          { id: "gender", label: "Gender" },
          { id: "performanceRating", label: "Performance rating" },
        ],
      },
    );

    expect(result.csv).toContain("female");
    expect(result.csv).toContain("5");
  });
});
