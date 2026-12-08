import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runners: new Map<string, (payload: unknown, ctx: unknown) => Promise<void>>(),
  saveExportArtifact: vi.fn(async () => undefined),
  saveStreamedExportArtifact: vi.fn(async () => undefined),
  deleteStorageObject: vi.fn(async () => undefined),
}));

vi.mock("../services/backgroundJobWorkerService.js", () => ({
  registerBackgroundJobRunner: (key: string, runner: (p: unknown, c: unknown) => Promise<void>) =>
    mocks.runners.set(key, runner),
}));
vi.mock("../services/exportArtifactService.js", () => ({
  saveExportArtifact: mocks.saveExportArtifact,
  saveStreamedExportArtifact: mocks.saveStreamedExportArtifact,
}));
vi.mock("../config/storage.js", () => ({
  resolveTenantExportKey: (_tenant: string, filename: string) => `exports/${filename}`,
  deleteStorageObject: mocks.deleteStorageObject,
  uploadStreamToStorage: async (
    _tenant: string,
    key: string,
    stream: NodeJS.ReadableStream,
  ): Promise<{ key: string; storageType: "local"; url: string }> => {
    for await (const _chunk of stream) {
      // drain
    }
    return { key, storageType: "local", url: `/uploads/${key}` };
  },
}));

const { registerModuleCsvExportJobRunner } =
  await import("../lib/registerModuleCsvExportJobRunner.js");

function ctx() {
  return {
    tenant: "demo",
    userId: "u-1",
    jobId: "job-1",
    updateProgress: vi.fn(async () => undefined),
    complete: vi.fn(async () => undefined),
  };
}

function register(chunks: string[]) {
  registerModuleCsvExportJobRunner({
    moduleId: "contacts",
    entityNounPlural: "contacts",
    buildExport: async () => ({ csv: "", filename: "x.csv", count: 0 }),
    async *generateStreamChunks() {
      for (const chunk of chunks) yield chunk;
      return { count: chunks.length, filename: "contacts.csv" };
    },
  });
  return mocks.runners.get("contacts:export")!;
}

describe("registerModuleCsvExportJobRunner artifact storage", () => {
  beforeEach(() => {
    mocks.runners.clear();
    mocks.saveExportArtifact.mockClear();
    mocks.saveStreamedExportArtifact.mockClear();
    mocks.deleteStorageObject.mockClear();
  });

  it("stores small exports inline in the registry and drops the blob", async () => {
    const runner = register(["id,name\n", "1,Ali\n"]);
    const runCtx = ctx();
    await runner({ viewerRole: "admin" }, runCtx);

    expect(mocks.saveExportArtifact).toHaveBeenCalledWith(
      "u-1",
      "job-1",
      "id,name\n1,Ali\n",
      "contacts.csv",
    );
    expect(mocks.saveStreamedExportArtifact).not.toHaveBeenCalled();
    expect(mocks.deleteStorageObject).toHaveBeenCalledTimes(1);
    expect(runCtx.complete).toHaveBeenCalledWith(expect.objectContaining({ hasDownload: true }));
  });

  it("keeps large exports in blob storage", async () => {
    const big = "x".repeat(300 * 1024);
    const runner = register([big, big]);
    await runner({ viewerRole: "admin" }, ctx());

    expect(mocks.saveExportArtifact).not.toHaveBeenCalled();
    expect(mocks.saveStreamedExportArtifact).toHaveBeenCalledWith(
      "u-1",
      "job-1",
      expect.objectContaining({ storageType: "local", filename: "contacts.csv" }),
    );
    expect(mocks.deleteStorageObject).not.toHaveBeenCalled();
  });
});
