import { beforeEach, describe, expect, it, vi } from "vitest";
import { CsvExportLimitError } from "@mms/be-core/jobs/exports";

const mocks = vi.hoisted(() => ({
  registerBackgroundJobRunner: vi.fn(),
  uploadStreamToStorage: vi.fn(),
  deleteStorageObject: vi.fn(),
  saveStreamedExportArtifact: vi.fn(),
  saveExportArtifact: vi.fn(),
}));

vi.mock("../services/backgroundJobWorkerService.js", () => ({
  registerBackgroundJobRunner: mocks.registerBackgroundJobRunner,
}));

vi.mock("../config/storage.js", () => ({
  resolveTenantExportKey: (tenant: string, filename: string) =>
    `tenants/${tenant}/exports/${filename}`,
  uploadStreamToStorage: mocks.uploadStreamToStorage,
  deleteStorageObject: mocks.deleteStorageObject,
}));

vi.mock("../services/exportArtifactService.js", () => ({
  saveExportArtifact: mocks.saveExportArtifact,
  saveStreamedExportArtifact: mocks.saveStreamedExportArtifact,
}));

import { registerModuleCsvExportJobRunner } from "../lib/registerModuleCsvExportJobRunner.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.uploadStreamToStorage.mockImplementation((_tenant, _key, stream: NodeJS.ReadableStream) => {
    stream.on("error", () => undefined);
    stream.resume();
    return Promise.resolve({ key: "tenants/demo/exports/items.csv", storageType: "local" });
  });
  mocks.deleteStorageObject.mockResolvedValue(undefined);
});

describe("export job runner partial artifact cleanup", () => {
  it("deletes the uploaded blob when the generator fails after starting the upload", async () => {
    registerModuleCsvExportJobRunner({
      moduleId: "test",
      entityNounPlural: "items",
      buildExport: async () => ({ csv: "", filename: "items.csv", count: 0 }),
      generateStreamChunks: async function* () {
        yield "id,name\n";
        throw new CsvExportLimitError("CSV export exceeds the maximum of 1 rows");
      },
    });

    const runner = mocks.registerBackgroundJobRunner.mock.calls[0]?.[1] as (
      payload: unknown,
      ctx: unknown,
    ) => Promise<void>;

    await expect(
      runner(
        { label: "Exporting items", viewerRole: "admin" },
        {
          tenant: "demo",
          userId: "user-1",
          jobId: "job-1",
          roleCatalog: [],
          updateProgress: vi.fn().mockResolvedValue(undefined),
          complete: vi.fn().mockResolvedValue(undefined),
          fail: vi.fn().mockResolvedValue(undefined),
        },
      ),
    ).rejects.toBeInstanceOf(CsvExportLimitError);

    expect(mocks.uploadStreamToStorage).toHaveBeenCalled();
    expect(mocks.deleteStorageObject).toHaveBeenCalledWith(
      "tenants/demo/exports/items.csv",
      "local",
    );
    expect(mocks.saveStreamedExportArtifact).not.toHaveBeenCalled();
    expect(mocks.saveExportArtifact).not.toHaveBeenCalled();
  });
});
