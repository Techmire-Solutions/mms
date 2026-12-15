import { afterEach, describe, expect, it, vi } from "vitest";

const { startServerBackgroundJob } = vi.hoisted(() => ({
  startServerBackgroundJob: vi.fn(),
}));

vi.mock("../backgroundJobs/index.js", () => ({
  startServerBackgroundJob,
}));

import { startServerModuleCsvExport } from "./startServerModuleCsvExport.js";
import { setCurrentAppLanguage } from "../i18n/documentLanguage.js";

describe("startServerModuleCsvExport", () => {
  afterEach(() => {
    setCurrentAppLanguage("en");
    vi.clearAllMocks();
  });

  it("adds the active app language to the export body", async () => {
    setCurrentAppLanguage("ar");
    startServerBackgroundJob.mockResolvedValue({ id: "job-1" });

    await startServerModuleCsvExport({
      path: "/api/students/export/csv",
      body: { label: "Export" },
    });

    expect(startServerBackgroundJob).toHaveBeenCalledWith({
      path: "/api/students/export/csv",
      body: { label: "Export", language: "ar" },
    });
  });

  it("keeps an explicit body language", async () => {
    setCurrentAppLanguage("ar");
    startServerBackgroundJob.mockResolvedValue({ id: "job-1" });

    await startServerModuleCsvExport({
      path: "/api/students/export/csv",
      body: { label: "Export", language: "ur" },
    });

    expect(startServerBackgroundJob).toHaveBeenCalledWith({
      path: "/api/students/export/csv",
      body: { label: "Export", language: "ur" },
    });
  });
});
