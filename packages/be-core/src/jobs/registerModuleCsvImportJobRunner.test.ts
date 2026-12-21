import { describe, expect, it, vi } from "vitest";
import { registerModuleCsvImportJobRunner } from "./registerModuleCsvImportJobRunner.js";
import { getBackgroundJobRunner } from "./jobRunnerRegistry.js";

function runContext() {
  return {
    tenant: "tenant-1",
    userId: "user-1",
    jobId: "job-1",
    viewerRole: "admin",
    updateProgress: vi.fn(async () => undefined),
    complete: vi.fn(async () => undefined),
    fail: vi.fn(async () => undefined),
  };
}

describe("registerModuleCsvImportJobRunner source rows", () => {
  it("remaps compacted error positions onto the server-parsed source rows", async () => {
    registerModuleCsvImportJobRunner({
      moduleId: "file-import-remap",
      entityNounPlural: "rows",
      importBatch: async (rows) => ({
        imported: rows.length,
        errors: [
          { row: 1, reason: "bad row" },
          { row: 3, reason: "also bad" },
        ],
      }),
    });
    const runner = getBackgroundJobRunner("file-import-remap:import");
    const ctx = runContext();

    await runner!(
      {
        rows: [{ name: "A" }, { name: "B" }, { name: "C" }],
        rowNumbers: [2, 4, 7],
        sourceRowOffset: 0,
        viewerRole: "admin",
      },
      ctx,
    );

    expect(ctx.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        errors: [
          { row: 2, reason: "bad row" },
          { row: 7, reason: "also bad" },
        ],
      }),
    );
  });

  it("remaps offset-numbered module errors (browser header offset) onto the exact source rows", async () => {
    // Module runners report `sourceRowOffset + index + 1`; with the browser's header offset (1)
    // the first submitted row is reported as row 2 and must map to rowNumbers[0], not [1].
    registerModuleCsvImportJobRunner({
      moduleId: "file-import-offset-remap",
      entityNounPlural: "rows",
      importBatch: async (rows, ctx) => ({
        imported: rows.length - 2,
        errors: [
          { row: ctx.sourceRowOffset + 0 + 1, reason: "first bad" },
          { row: ctx.sourceRowOffset + 2 + 1, reason: "third bad" },
        ],
      }),
    });
    const runner = getBackgroundJobRunner("file-import-offset-remap:import");
    const ctx = runContext();

    await runner!(
      {
        rows: [{ name: "A" }, { name: "B" }, { name: "C" }],
        rowNumbers: [2, 5, 9],
        sourceRowOffset: 1,
        viewerRole: "admin",
      },
      ctx,
    );

    expect(ctx.complete).toHaveBeenCalledWith(
      expect.objectContaining({
        errors: [
          { row: 2, reason: "first bad" },
          { row: 9, reason: "third bad" },
        ],
      }),
    );
  });

  it("fails a job whose source-row metadata does not align with the rows", async () => {
    registerModuleCsvImportJobRunner({
      moduleId: "file-import-misaligned",
      entityNounPlural: "rows",
      importBatch: async () => ({ imported: 0 }),
    });
    const runner = getBackgroundJobRunner("file-import-misaligned:import");

    await expect(
      runner!({ rows: [{ name: "A" }], rowNumbers: [2, 3], viewerRole: "admin" }, runContext()),
    ).rejects.toThrow("rowNumbers must align");
  });

  it("merges filtered duplicate rows into the result and keeps the original total", async () => {
    const importBatch = vi.fn(async (rows: unknown[]) => ({
      imported: rows.length,
      errors: [{ row: 1, reason: "module row error" }],
    }));
    registerModuleCsvImportJobRunner({
      moduleId: "file-import-duplicates",
      entityNounPlural: "rows",
      importBatch,
    });
    const runner = getBackgroundJobRunner("file-import-duplicates:import");
    const ctx = runContext();

    await runner!(
      {
        rows: [{ name: "A" }, { name: "C" }],
        rowNumbers: [2, 5],
        sourceRowOffset: 0,
        viewerRole: "admin",
        originalTotal: 4,
        preErrors: [{ row: 3, reason: "Duplicate row (matches row 2)" }],
      },
      ctx,
    );

    expect(importBatch).toHaveBeenCalledWith(
      [{ name: "A" }, { name: "C" }],
      expect.objectContaining({
        updateProgress: expect.any(Function),
      }),
    );
    expect(ctx.complete).toHaveBeenCalledWith({
      label: "Imported 2 of 4 rows",
      progress: { current: 2, total: 4 },
      errors: [
        { row: 2, reason: "module row error" },
        { row: 3, reason: "Duplicate row (matches row 2)" },
      ],
    });
  });

  it("completes a file whose rows were all skipped as duplicates without calling importBatch", async () => {
    const importBatch = vi.fn(async () => ({ imported: 0 }));
    registerModuleCsvImportJobRunner({
      moduleId: "file-import-all-duplicates",
      entityNounPlural: "rows",
      importBatch,
    });
    const runner = getBackgroundJobRunner("file-import-all-duplicates:import");
    const ctx = runContext();

    await runner!(
      {
        rows: [],
        rowNumbers: [],
        sourceRowOffset: 0,
        viewerRole: "admin",
        originalTotal: 2,
        preErrors: [
          { row: 2, reason: "Duplicate row (matches row 1)" },
          { row: 3, reason: "Duplicate row (matches row 1)" },
        ],
      },
      ctx,
    );

    expect(importBatch).not.toHaveBeenCalled();
    expect(ctx.complete).toHaveBeenCalledWith({
      label: "Imported 0 of 2 rows",
      progress: { current: 0, total: 2 },
      errors: [
        { row: 2, reason: "Duplicate row (matches row 1)" },
        { row: 3, reason: "Duplicate row (matches row 1)" },
      ],
    });
  });
});
