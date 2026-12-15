import { ensureAppLanguagePack, translateTransferLabel } from "@mms/contracts";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listExamsByWorkspace: vi.fn(),
  listSessionClassNames: vi.fn(),
}));

vi.mock("../repository/index.js", () => ({
  examinationsRepository: {
    listExamsByWorkspace: (...args: unknown[]) => mocks.listExamsByWorkspace(...args),
    listSessionClassNames: (...args: unknown[]) => mocks.listSessionClassNames(...args),
  },
}));

import { buildExaminationsCsvExport } from "../services/examinationsExportService.js";

const exam = {
  id: "exam-1",
  name: "Midterm Evaluation 2024",
  subject: "Tajweed Rules",
  totalMarks: 100,
  passingMarks: 50,
  date: "2024-11-15",
  duration: 60,
  classIds: ["class-1", "class-2"],
  status: "scheduled",
  description: "Oral evaluation in room 302",
  resultsFinalizedAt: "2026-01-15T10:00:00Z",
};

const classNames = [
  { id: "class-1", name: "Class 5 - A" },
  { id: "class-2", name: "Class 6 - B" },
];

describe("examinations CSV export", () => {
  it("uses manifest headers and ignores client-supplied labels", async () => {
    mocks.listExamsByWorkspace.mockResolvedValue([exam]);
    mocks.listSessionClassNames.mockResolvedValue(classNames);

    const result = await buildExaminationsCsvExport(
      {},
      { viewerRole: "admin", columns: [{ id: "title", label: "Injected Header" }] },
      "demo",
    );

    expect(result.csv).toContain("Examination Title");
    expect(result.csv).not.toContain("Injected Header");
  });

  it("exports class ids and publication state through the manifest projection", async () => {
    mocks.listExamsByWorkspace.mockResolvedValue([exam]);
    mocks.listSessionClassNames.mockResolvedValue(classNames);

    const result = await buildExaminationsCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [
          { id: "classes", label: "Classes" },
          { id: "resultsFinalizedAt", label: "Results Published At" },
        ],
      },
      "demo",
    );

    expect(result.csv).toContain("class-1 | class-2");
    expect(result.csv).toContain("2026-01-15T10:00:00Z");
  });

  it("maps class ids to importable class names", async () => {
    mocks.listExamsByWorkspace.mockResolvedValue([exam]);
    mocks.listSessionClassNames.mockResolvedValue(classNames);

    const result = await buildExaminationsCsvExport(
      {},
      { viewerRole: "admin", columns: [{ id: "className", label: "Class" }] },
      "demo",
    );

    expect(result.csv).toContain("Class 5 - A | Class 6 - B");
  });
  it("localizes manifest headers for the requested UI language", async () => {
    await ensureAppLanguagePack("ar");
    mocks.listExamsByWorkspace.mockResolvedValue([exam]);
    mocks.listSessionClassNames.mockResolvedValue(classNames);

    const result = await buildExaminationsCsvExport(
      {},
      { viewerRole: "admin", language: "ar" },
      "demo",
    );

    expect(result.csv).toContain(translateTransferLabel("Examination Title", "ar"));
    expect(result.csv).not.toContain("Examination Title");
  });
});
