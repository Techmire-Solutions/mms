import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import {
  validateImportRows,
  runImportPipeline,
  buildExportGrid,
  yieldExportGridChunks,
  filterExportColumnsByVisibility,
  csvSerializer,
  jsonSerializer,
  getSerializer,
} from "../dataTransfer/index.js";

describe("validateImportRows", () => {
  const schema = z.object({
    id: z.string(),
    score: z.number(),
  });

  it("validates rows and collects per-row errors with 1-based indexing", () => {
    const raw = [
      { id: "a", score: 10 },
      { id: "b", score: "not-a-number" },
      { id: "c", score: 20 },
    ];
    const { valid, rowNumbers, errors } = validateImportRows(raw, schema);
    expect(valid).toHaveLength(2);
    expect(valid[0]).toEqual({ id: "a", score: 10 });
    expect(valid[1]).toEqual({ id: "c", score: 20 });
    expect(rowNumbers).toEqual([1, 3]);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.row).toBe(2);
    expect(errors[0]?.reason).toContain("score");
  });

  it("sanitizes Unicode BiDi override characters before validation", () => {
    const textWithBidi = "test\u202Ereversed";
    const row = [{ id: textWithBidi, score: 5 }];
    const { valid } = validateImportRows(row, schema);
    expect(valid[0]?.id).not.toContain("\u202E");
  });
});

describe("runImportPipeline", () => {
  const schema = z.object({ code: z.string() });

  it("stops before persisting when the job signal is already aborted", async () => {
    const persist = vi.fn();
    const controller = new AbortController();
    controller.abort();

    await expect(
      runImportPipeline([{ code: "alpha" }], { rowSchema: schema }, persist, {
        tenant: "demo",
        userId: "u1",
        jobId: "j1",
        viewerRole: "admin",
        signal: controller.signal,
        updateProgress: vi.fn(),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(persist).not.toHaveBeenCalled();
  });

  it("coordinates validate, transform, chunking, and progress updates", async () => {
    const raw = [{ code: "alpha" }, { code: "beta" }, { code: "bad-syntax" }];
    const updateProgress = vi.fn();
    const ctx = {
      tenant: "demo",
      userId: "u1",
      jobId: "j1",
      viewerRole: "admin",
      updateProgress,
    };

    const result = await runImportPipeline(
      raw,
      {
        rowSchema: schema,
        maxBatch: 1,
        transform: (row) => {
          if (row.code === "bad-syntax") throw new Error("Rejected syntax");
          return { code: row.code.toUpperCase() };
        },
      },
      async (chunk) => ({ imported: chunk.length }),
      ctx,
    );

    expect(result.total).toBe(3);
    expect(result.imported).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.errors?.some((error) => error.row === 3)).toBe(true);
    expect(updateProgress).toHaveBeenCalled();
  });

  it("reports transform failures against the source row even after earlier invalid rows", async () => {
    const strict = z.object({ code: z.string().min(1) });
    const raw = [{ code: "ok" }, { code: "" }, { code: "bad" }];
    const persistContexts: Array<{ rowNumbers?: number[]; offset?: number }> = [];

    const result = await runImportPipeline(
      raw,
      {
        rowSchema: strict,
        maxBatch: 2,
        transform: (row) => {
          if (row.code === "bad") throw new Error("Rejected syntax");
          return row;
        },
      },
      async (_chunk, ctx) => {
        persistContexts.push({ rowNumbers: ctx.rowNumbers, offset: ctx.offset });
        return { imported: _chunk.length };
      },
      {
        tenant: "demo",
        userId: "u1",
        jobId: "j1",
        viewerRole: "admin",
        rowNumberOffset: 1,
        updateProgress: vi.fn(),
      },
    );

    expect(result.imported).toBe(1);
    expect(result.failed).toBe(2);
    expect(result.errors?.find((error) => error.reason === "Rejected syntax")?.row).toBe(4);
    expect(result.errors?.find((error) => error.reason.includes("code"))?.row).toBe(3);
    expect(persistContexts[0]?.rowNumbers).toEqual([2]);
  });
});

describe("buildExportGrid & serializers", () => {
  const columns = [
    { id: "name", label: "Name" },
    { id: "role", label: "Role" },
  ];
  const rows = [
    { name: "Alice", role: "Teacher" },
    { name: "Bob", role: null },
  ];
  const extractor = (row: (typeof rows)[0], colId: string) =>
    colId === "name" ? row.name : row.role;

  it("builds a 2D grid with header row", () => {
    const grid = buildExportGrid(rows, columns, extractor);
    expect(grid).toEqual([
      ["Name", "Role"],
      ["Alice", "Teacher"],
      ["Bob", ""],
    ]);
  });

  it("yields chunks via generator", () => {
    const chunks = Array.from(yieldExportGridChunks(rows, columns, extractor, 1));
    expect(chunks).toHaveLength(3); // header chunk + 2 single-row chunks
    expect(chunks[0]).toEqual([["Name", "Role"]]);
  });

  it("serializes CSV and escapes values safely", () => {
    const grid = [
      ["Title", "Formula"],
      ["Item 1", "=SUM(A1:A2)"],
    ];
    const csv = csvSerializer.serialize(grid);
    expect(csv).toContain('"Title","Formula"');
    expect(csv).toContain("'=SUM(A1:A2)"); // Prepended single quote prevents injection
  });

  it("serializes JSON to array of record objects", () => {
    const grid = [
      ["Name", "Role"],
      ["Alice", "Teacher"],
    ];
    const jsonStr = jsonSerializer.serialize(grid);
    expect(JSON.parse(jsonStr)).toEqual([{ Name: "Alice", Role: "Teacher" }]);
  });

  it("retrieves serializers from registry", () => {
    expect(getSerializer("csv")).toBe(csvSerializer);
    expect(getSerializer("json")).toBe(jsonSerializer);
  });
});

describe("filterExportColumnsByVisibility", () => {
  const columns = [
    { id: "id", label: "ID" },
    { id: "phone", label: "Phone" },
    { id: "notes", label: "Notes" },
  ];

  it("always retains columns in alwaysVisible set", () => {
    const filtered = filterExportColumnsByVisibility(columns, {
      fieldsByTab: {},
      formTabs: [],
      viewerRole: "teacher",
      alwaysVisible: new Set(["id"]),
    });
    expect(filtered.map((c) => c.id)).toContain("id");
  });
});
