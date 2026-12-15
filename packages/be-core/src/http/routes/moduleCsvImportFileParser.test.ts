import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  ensureAppLanguagePack,
  facultyDepartmentTransferSchema,
  localizeImportMappings,
  type ModuleTransferSchema,
} from "@mms/contracts";
import { parseModuleCsvImportFile } from "./moduleCsvImportFileParser.js";

const schema = facultyDepartmentTransferSchema as unknown as ModuleTransferSchema<
  Record<string, unknown>
>;

function csvBuffer(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

async function xlsxBuffer(workbook: ExcelJS.Workbook): Promise<Uint8Array> {
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

describe("parseModuleCsvImportFile", () => {
  it("maps a canonical CSV into transfer rows with source row numbers", async () => {
    const result = await parseModuleCsvImportFile({
      buffer: csvBuffer("Department Name,Description,Status\nScience,Science dept,active\n"),
      filename: "departments.csv",
      schema,
      language: "en",
      maxRows: 500,
    });

    expect(result).toMatchObject({
      ok: true,
      data: {
        rows: [{ name: "Science", description: "Science dept", status: "active" }],
        rowNumbers: [2],
        rowErrors: [],
      },
    });
  });

  it("accepts localized headers for the requested UI language", async () => {
    await ensureAppLanguagePack("ar");
    const localized = localizeImportMappings(
      facultyDepartmentTransferSchema.importMappings,
      "ar",
    ).map((mapping) => mapping.header);
    const result = await parseModuleCsvImportFile({
      buffer: csvBuffer(`${localized.join(",")}\nScience,Science dept,active\n`),
      filename: "departments.csv",
      schema,
      language: "ar",
      maxRows: 500,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.rows[0]).toMatchObject({ name: "Science" });
  });

  it("keeps valid rows and reports mapping row errors", async () => {
    const result = await parseModuleCsvImportFile({
      buffer: csvBuffer(
        "Department Name,Description,Status\nScience,Science dept,active\n,Missing name,active\n",
      ),
      filename: "departments.csv",
      schema,
      language: "en",
      maxRows: 500,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.rows).toHaveLength(1);
      expect(result.data.rowNumbers).toEqual([2]);
      expect(result.data.rowErrors).toEqual([
        { row: 3, error: "Missing required field: Department Name" },
      ]);
    }
  });

  it("rejects a file with missing required headers", async () => {
    const result = await parseModuleCsvImportFile({
      buffer: csvBuffer("Description,Status\nScience dept,active\n"),
      filename: "departments.csv",
      schema,
      language: "en",
      maxRows: 500,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missingHeaders).toContain("Department Name");
      expect(result.message).toMatch(/header/i);
    }
  });

  it("reads XLSX rows and warns about additional sheets", async () => {
    const workbook = new ExcelJS.Workbook();
    const first = workbook.addWorksheet("Departments");
    first.addRow(["Department Name", "Description", "Status"]);
    first.addRow(["Science", "Science dept", "active"]);
    workbook.addWorksheet("Notes");
    const result = await parseModuleCsvImportFile({
      buffer: await xlsxBuffer(workbook),
      filename: "departments.xlsx",
      schema,
      language: "en",
      maxRows: 500,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.rows[0]).toMatchObject({ name: "Science" });
      expect(result.data.warnings).toHaveLength(1);
    }
  });

  it("rejects an XLSX formula without a cached result", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Departments");
    sheet.addRow(["Department Name", "Description", "Status"]);
    sheet.addRow(["Science", { formula: "1+1" }, "active"]);
    const result = await parseModuleCsvImportFile({
      buffer: await xlsxBuffer(workbook),
      filename: "departments.xlsx",
      schema,
      language: "en",
      maxRows: 500,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]?.error).toContain("no cached result");
    }
  });

  it("rejects unsupported file types and over-limit CSV row counts", async () => {
    const unsupported = await parseModuleCsvImportFile({
      buffer: csvBuffer("Department Name\nScience\n"),
      filename: "departments.xls",
      schema,
      language: "en",
      maxRows: 500,
    });
    expect(unsupported.ok).toBe(false);

    const tooMany = await parseModuleCsvImportFile({
      buffer: csvBuffer("Department Name\nA\nB\nC\n"),
      filename: "departments.csv",
      schema,
      language: "en",
      maxRows: 2,
    });
    expect(tooMany.ok).toBe(false);
  });
});
