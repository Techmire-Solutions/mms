import { createHash } from "node:crypto";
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
      "text/csv; charset=utf-8",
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
      expect.objectContaining({
        storageType: "local",
        filename: "contacts.csv",
        sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
    expect(mocks.deleteStorageObject).not.toHaveBeenCalled();
  });

  it("passes the requested language to the streaming generator", async () => {
    let seenLanguage: string | undefined;
    registerModuleCsvExportJobRunner({
      moduleId: "language-test",
      entityNounPlural: "rows",
      buildExport: async () => ({ csv: "", filename: "x.csv", count: 0 }),
      async *generateStreamChunks(_query, options) {
        seenLanguage = options.language;
        yield "id\n";
        return { count: 1, filename: "rows.csv" };
      },
    });
    const runner = mocks.runners.get("language-test:export")!;
    await runner({ viewerRole: "admin", language: "ar" }, ctx());

    expect(seenLanguage).toBe("ar");
  });

  it("forwards a generator's running row count to updateProgress with an unknown total", async () => {
    registerModuleCsvExportJobRunner({
      moduleId: "progress-test",
      entityNounPlural: "rows",
      buildExport: async () => ({ csv: "", filename: "rows.csv", count: 0 }),
      async *generateStreamChunks(_query, options) {
        yield "id\n1\n";
        options.onProgress?.(5);
        return { count: 5, filename: "rows.csv" };
      },
    });
    const runner = mocks.runners.get("progress-test:export")!;
    const runCtx = ctx();
    await runner({ viewerRole: "admin" }, runCtx);

    expect(runCtx.updateProgress).toHaveBeenCalledWith(5, 0);
  });

  it("streams JSON to an inline artifact with the JSON content type", async () => {
    let seenFormat: string | undefined;
    registerModuleCsvExportJobRunner({
      moduleId: "json-export-test",
      entityNounPlural: "rows",
      formats: ["csv", "json", "xlsx"],
      buildExport: async () => ({ csv: "", filename: "rows.csv", count: 0 }),
      generateStreamChunks: async function* (_query, options) {
        seenFormat = options.format;
        yield "[";
        yield '{"Name":"Ali"}';
        yield "]";
        return { count: 1, filename: "rows.json" };
      },
    });
    const runner = mocks.runners.get("json-export-test:export")!;
    await runner({ viewerRole: "admin", format: "json", filename: "rows.csv" }, ctx());

    expect(seenFormat).toBe("json");
    expect(mocks.saveExportArtifact).toHaveBeenCalledWith(
      "u-1",
      "job-1",
      '[{"Name":"Ali"}]',
      "rows.json",
      "application/json; charset=utf-8",
    );
    expect(mocks.saveStreamedExportArtifact).not.toHaveBeenCalled();
  });

  function registerXlsx(chunks: Buffer[]) {
    registerModuleCsvExportJobRunner({
      moduleId: "xlsx-export-test",
      entityNounPlural: "rows",
      formats: ["csv", "json", "xlsx"],
      buildExport: async () => ({ csv: "", filename: "rows.csv", count: 0 }),
      generateStreamChunks: async function* () {
        for (const chunk of chunks) yield chunk;
        return { count: 1, filename: "rows.xlsx" };
      },
    });
    return mocks.runners.get("xlsx-export-test:export")!;
  }

  it("stores a small XLSX inline (base64) so the download never needs the worker's disk", async () => {
    const bytes = Buffer.from("PK\u0003\u0004xlsx");
    const runner = registerXlsx([bytes]);
    await runner({ viewerRole: "admin", format: "xlsx", filename: "rows.csv" }, ctx());

    expect(mocks.saveStreamedExportArtifact).not.toHaveBeenCalled();
    expect(mocks.saveExportArtifact).toHaveBeenCalledWith(
      "u-1",
      "job-1",
      bytes.toString("base64"),
      "rows.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      { encoding: "base64", sha256: createHash("sha256").update(bytes).digest("hex") },
    );
    expect(mocks.deleteStorageObject).toHaveBeenCalledTimes(1);
  });

  it("keeps a large XLSX in blob storage", async () => {
    const big = Buffer.alloc(300 * 1024, 1);
    const runner = registerXlsx([big, big]);
    await runner({ viewerRole: "admin", format: "xlsx", filename: "rows.csv" }, ctx());

    expect(mocks.saveExportArtifact).not.toHaveBeenCalled();
    expect(mocks.saveStreamedExportArtifact).toHaveBeenCalledWith(
      "u-1",
      "job-1",
      expect.objectContaining({
        filename: "rows.xlsx",
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        storageType: "local",
      }),
    );
  });

  it("rejects a format the module did not declare", async () => {
    const runner = register(["id\n"]);
    await expect(runner({ viewerRole: "admin", format: "json" }, ctx())).rejects.toThrow(
      /not supported/i,
    );
  });
});
