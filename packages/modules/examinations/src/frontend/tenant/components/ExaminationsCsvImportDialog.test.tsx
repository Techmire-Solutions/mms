import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@tanstack/react-query", async (importOriginal: any) => {
  const actual = await (importOriginal as any)("@tanstack/react-query");
  return { ...actual, useQueryClient: () => ({ invalidateQueries: vi.fn() }) };
});
vi.mock("@mms/fe-core/i18n", async () => {
  const { useTranslationEnMock } = await import("../test/useTranslationEnMock");
  return { useTranslation: useTranslationEnMock() };
});

import { ExaminationsCsvImportDialog } from "./ExaminationsCsvImportDialog";

vi.mock("@mms/fe-core/api/download", () => ({
  triggerFileDownload: vi.fn(),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@mms/fe-core/i18n", async () => {
  const { useTranslationEnMock } = await import("../test/useTranslationEnMock");
  return { useTranslation: useTranslationEnMock() };
});

const mockStartServerImport = vi.fn().mockResolvedValue({
  id: "job-examinations-1",
  label: "Imported 1 examination",
  status: "completed",
  progress: { current: 1, total: 1 },
});

vi.mock("@mms/fe-core/backgroundJobs/startServerModuleCsvImport", () => ({
  startServerModuleCsvImport: (...args: unknown[]) => mockStartServerImport(...args),
}));

vi.mock("@mms/fe-core/api/client", () => ({
  apiJson: vi.fn().mockResolvedValue({ errors: [] }),
}));

describe("ExaminationsCsvImportDialog", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
  });

  it("renders nothing when closed or without write permission", () => {
    act(() => {
      root.render(<ExaminationsCsvImportDialog open={false} onClose={vi.fn()} canWrite={true} />);
    });
    expect(document.body.textContent).toBe("");

    act(() => {
      root.render(<ExaminationsCsvImportDialog open={true} onClose={vi.fn()} canWrite={false} />);
    });
    expect(document.body.textContent).toBe("");
  });

  it("renders dialog elements when open with write access", () => {
    act(() => {
      root.render(<ExaminationsCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />);
    });
    expect(document.body.textContent).toContain("Import");
  });
});
