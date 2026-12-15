import { afterEach, describe, expect, it, vi } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";

const { apiJson, poll, upsert, getLanguage } = vi.hoisted(() => ({
  apiJson: vi.fn(),
  poll: vi.fn(),
  upsert: vi.fn(),
  getLanguage: vi.fn(() => "ar"),
}));

vi.mock("@mms/fe-core/api/client", () => ({ apiJson }));
vi.mock("./pollBackgroundJob", () => ({ pollBackgroundJobUntilDone: poll }));
vi.mock("./store", () => ({ upsertLocalBackgroundJob: upsert }));
vi.mock("../i18n/documentLanguage.js", () => ({ getCurrentAppLanguage: getLanguage }));

import { startServerModuleCsvImportFile } from "./startServerModuleCsvImportFile";

const runningJob: BackgroundJobRecord = {
  id: "job-1",
  moduleId: "students",
  kind: "import",
  status: "running",
  label: "Importing students",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("startServerModuleCsvImportFile", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("posts multipart form data and polls the queued job while returning diagnostics", async () => {
    const diagnostics = {
      rowErrors: [{ row: 3, error: "Missing required field: Name" }],
      warnings: ["The workbook has 1 additional sheet(s)"],
    };
    apiJson.mockResolvedValue({ job: runningJob, diagnostics });
    poll.mockResolvedValue({ ...runningJob, status: "completed" });
    const file = new File(["Name\nAli\n"], "students.csv", { type: "text/csv" });

    const onProgress = vi.fn();
    const result = await startServerModuleCsvImportFile({
      path: "/api/students/import/file",
      file,
      label: "Importing students",
      idempotencyKey: "key-123",
      duplicatePolicy: "skip",
      onProgress,
    });

    expect(result).toMatchObject({
      job: { id: "job-1", status: "completed" },
      diagnostics,
    });
    expect(upsert).toHaveBeenCalledWith(runningJob);
    expect(poll).toHaveBeenCalledWith("job-1", { onUpdate: onProgress });

    const [path, init] = apiJson.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/api/students/import/file");
    expect(init.method).toBe("POST");
    const form = init.body as FormData;
    expect(form.get("language")).toBe("ar");
    expect(form.get("label")).toBe("Importing students");
    expect(form.get("idempotencyKey")).toBe("key-123");
    expect(form.get("duplicatePolicy")).toBe("skip");
    expect((form.get("file") as File).name).toBe("students.csv");
  });

  it("returns an already-terminal response without polling", async () => {
    const completed = { ...runningJob, status: "completed" as const };
    apiJson.mockResolvedValue({ job: completed });
    const file = new File(["Name\nAli\n"], "students.csv", { type: "text/csv" });

    const result = await startServerModuleCsvImportFile({
      path: "/api/students/import/file",
      file,
    });

    expect(result.job).toEqual(completed);
    expect(poll).not.toHaveBeenCalled();
  });
});
