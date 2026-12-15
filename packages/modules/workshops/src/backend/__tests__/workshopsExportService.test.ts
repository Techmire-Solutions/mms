import { ensureAppLanguagePack, translateTransferLabel } from "@mms/contracts";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listWorkshopsPage: vi.fn(),
}));

vi.mock("../repository/workshopsRepositoryAdapter.js", () => ({
  workshopsRepository: {
    listWorkshopsPage: (...args: unknown[]) => mocks.listWorkshopsPage(...args),
  },
}));

import { buildWorkshopsCsvExport } from "../services/workshopsExportService.js";

const workshop = {
  id: "workshop-1",
  title: "Summer Hifz Intensive",
  description: "Weekday hifz revision programme",
  startDate: "2025-07-01",
  endDate: "2025-07-31",
  registrationDeadline: "2025-06-25",
  capacity: 40,
  fee: 1500,
  programId: null,
  subjectId: null,
  minAttendancePct: 75,
  minScorePct: 60,
  participantCount: 12,
  waitlistEnabled: false,
  status: "open",
  phase: "registration",
};

describe("workshops CSV export", () => {
  it("resolves columns from the manifest and ignores client-supplied labels", async () => {
    mocks.listWorkshopsPage.mockResolvedValue({ workshops: [workshop], hasMore: false });

    const result = await buildWorkshopsCsvExport(
      {},
      { viewerRole: "admin", columns: [{ id: "title", label: "Injected Header" }] },
      "demo",
    );

    expect(result.csv).toContain("Title");
    expect(result.csv).not.toContain("Injected Header");
  });
  it("localizes manifest headers for the requested UI language", async () => {
    await ensureAppLanguagePack("ar");
    mocks.listWorkshopsPage.mockResolvedValue({ workshops: [workshop], hasMore: false });

    const result = await buildWorkshopsCsvExport(
      {},
      { viewerRole: "admin", language: "ar" },
      "demo",
    );

    const header = result.csv.split("\n")[0] ?? "";
    expect(header).toContain(translateTransferLabel("Title", "ar"));
    expect(header).not.toContain("Title");
  });
});
