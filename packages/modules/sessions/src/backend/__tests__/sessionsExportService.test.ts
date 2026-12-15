import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadSessionsPage: vi.fn(),
  loadSessionsByIds: vi.fn(),
  loadSettings: vi.fn(),
}));

vi.mock("../services/sessionService.js", () => ({
  loadSessionsPage: (...args: unknown[]) => mocks.loadSessionsPage(...args),
  loadSessionsByIds: (...args: unknown[]) => mocks.loadSessionsByIds(...args),
}));

vi.mock("../services/sessionConfigService.js", () => ({
  loadSessionsSettingsCombined: (...args: unknown[]) => mocks.loadSettings(...args),
}));

import { buildSessionsCsvExport } from "../services/sessionsExportService.js";

const session = {
  id: "sess-1",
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

describe("sessions CSV export", () => {
  it("uses manifest headers and ignores client-supplied labels", async () => {
    mocks.loadSettings.mockResolvedValue(null);
    mocks.loadSessionsPage.mockResolvedValue({ sessions: [session], hasMore: false });

    const result = await buildSessionsCsvExport(
      {},
      { viewerRole: "admin", columns: [{ id: "enrolled", label: "Injected Header" }] },
    );

    expect(result.csv).toContain("Enrolled Students");
    expect(result.csv).not.toContain("Injected Header");
  });

  it("exports computed class and faculty projections", async () => {
    mocks.loadSettings.mockResolvedValue(null);
    mocks.loadSessionsPage.mockResolvedValue({ sessions: [session], hasMore: false });

    const result = await buildSessionsCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [
          { id: "duration", label: "Duration" },
          { id: "classesCount", label: "Classes Count" },
          { id: "facultyNames", label: "Assigned Faculty" },
        ],
      },
    );

    expect(result.csv).toContain("2026-06-01 → 2026-07-31");
    expect(result.csv).toContain("2");
    expect(result.csv).toContain("Qari Usama; Sheikh Abdullah");
  });
});
