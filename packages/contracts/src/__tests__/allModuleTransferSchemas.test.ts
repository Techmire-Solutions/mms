import { describe, it, expect } from "vitest";
import {
  getAllModuleTransferCoverage,
  getModuleTransferSchema,
  isSystemMetadataKey,
} from "../dataTransfer/index.js";

describe("All Module Transfer Schemas (Monorepo Symmetry & Whitelist)", () => {
  it("provides an implemented, registered schema for every cataloged module", () => {
    const coverage = getAllModuleTransferCoverage();
    expect(coverage).toHaveLength(19);
    for (const record of coverage) {
      expect(record.status).toBe("implemented");
      const schema = getModuleTransferSchema(record.moduleId);
      expect(schema).toBeDefined();
      expect(schema?.moduleId).toBe(record.moduleId);
    }
  });

  it("strictly enforces the Field Whitelist on every module schema", () => {
    const coverage = getAllModuleTransferCoverage();
    for (const record of coverage) {
      const schema = getModuleTransferSchema(record.moduleId);
      expect(schema).toBeDefined();
      if (!schema) continue;

      for (const col of schema.exportColumns) {
        expect(isSystemMetadataKey(col.id)).toBe(false);
        expect(isSystemMetadataKey(col.label)).toBe(false);
      }

      for (const mapping of schema.importMappings) {
        expect(isSystemMetadataKey(mapping.key)).toBe(false);
        expect(isSystemMetadataKey(mapping.header)).toBe(false);
        if (mapping.aliases) {
          for (const alias of mapping.aliases) {
            expect(isSystemMetadataKey(alias)).toBe(false);
          }
        }
      }
    }
  });

  it("guarantees bidirectional 1:1 header symmetry on every module schema", () => {
    const coverage = getAllModuleTransferCoverage();
    for (const record of coverage) {
      const schema = getModuleTransferSchema(record.moduleId);
      expect(schema).toBeDefined();
      if (!schema) continue;

      const importHeaders = schema.importMappings.map((m) => m.header);
      const importable = new Set(schema.importMappings.map((m) => m.key));
      const exportable = new Set(schema.exportColumns.map((c) => c.id));
      // Export-only and import-only fields are intentionally one-directional; every
      // bidirectional field must keep the exact same header.
      const exportLabels = schema.exportColumns
        .filter((column) => importable.has(column.id))
        .map((column) => column.label);
      const bidirectionalImportHeaders = schema.importMappings
        .filter((mapping) => exportable.has(mapping.key))
        .map((mapping) => mapping.header);
      expect(exportLabels).toEqual(bidirectionalImportHeaders);
      expect(schema.exportColumns.length).toBeGreaterThan(0);
      expect(importHeaders.length).toBeGreaterThan(0);
    }
  });

  it("generates non-empty CSV templates with sample data for every module", () => {
    const coverage = getAllModuleTransferCoverage();
    for (const record of coverage) {
      const schema = getModuleTransferSchema(record.moduleId);
      expect(schema).toBeDefined();
      if (!schema) continue;

      const template = schema.generateTemplate();
      expect(template).toBeTruthy();
      const firstLine = template.split("\n")[0];
      expect(firstLine).toContain(schema.exportColumns[0].label);
    }
  });

  it("derives the import row validator from each module's field catalog", async () => {
    const coverage = getAllModuleTransferCoverage();
    for (const record of coverage) {
      const schema = getModuleTransferSchema(record.moduleId);
      expect(schema).toBeDefined();
      if (!schema) continue;
      expect(typeof schema.importRowSchema.safeParse).toBe("function");
    }

    const { studentsTransferSchema } = await import("../dataTransfer/index.js");
    expect(
      studentsTransferSchema.importRowSchema.safeParse({ name: "x".repeat(201) }).success,
    ).toBe(false);
    expect(
      studentsTransferSchema.importRowSchema.safeParse({
        name: "Ali ibn Husayn",
        discountPct: 10,
      }).success,
    ).toBe(true);
  });

  it("keeps strict required validation for the marks transfer schema", async () => {
    const { examinationsMarksTransferSchema } = await import("../dataTransfer/index.js");
    expect(examinationsMarksTransferSchema.importRowSchema.safeParse({}).success).toBe(false);
    expect(
      examinationsMarksTransferSchema.importRowSchema.safeParse({
        rollNumber: "EX-1092",
        marksObtained: 85,
      }).success,
    ).toBe(true);
    expect(
      examinationsMarksTransferSchema.importRowSchema.safeParse({
        rollNumber: "EX-1092",
        marksObtained: 85,
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("uses the enrollment manifest to enforce its id-or-name refinement", async () => {
    const { enrollmentsImportBodySchema } = await import("../schemas/moduleImport.dto.js");
    expect(
      enrollmentsImportBodySchema.safeParse({
        rows: [{ studentId: "STU-1", sessionId: "SES-1", classId: "CLS-1" }],
      }).success,
    ).toBe(true);
    expect(
      enrollmentsImportBodySchema.safeParse({
        rows: [{ studentId: "STU-1", sessionId: "SES-1" }],
      }).success,
    ).toBe(false);
  });

  it("accepts any students body row and validates each row with the manifest schema", async () => {
    const { studentsImportBodySchema, studentImportRowSchema } =
      await import("../schemas/moduleImport.dto.js");
    // One bad row must fail on its own row, not reject the whole file.
    expect(studentsImportBodySchema.safeParse({ rows: [{ name: "x".repeat(201) }] }).success).toBe(
      true,
    );
    expect(studentImportRowSchema.safeParse({ name: "Ali", discountPct: 20 }).success).toBe(true);
    expect(studentImportRowSchema.safeParse({ name: "x".repeat(201) }).success).toBe(false);
  });

  it("performs clean export-to-import roundtrip on studentTransferSchema", async () => {
    const { studentsTransferSchema } = await import("../dataTransfer/index.js");
    const student = {
      name: "Muhammad Baqir",
      grNumber: "GR-2099",
      studentId: "STU-99",
      gender: "male",
      dob: "2012-05-14",
      city: "Karachi",
      phone: "+923001122334",
      email: "baqir@madrasa.org",
      fatherName: "Ali Raza",
      status: "active",
      notes: "Scholar student",
    };

    const csv = studentsTransferSchema.toExportCsv([student]);
    expect(csv).toContain('"Student Name","GR Number"');
    expect(csv).toContain('"Muhammad Baqir","GR-2099"');

    const result = studentsTransferSchema.fromImportCsv(csv);
    expect(result.missingHeaders).toHaveLength(0);
    expect(result.rowErrors).toHaveLength(0);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      name: "Muhammad Baqir",
      grNumber: "GR-2099",
      studentId: "STU-99",
      gender: "male",
      dob: "2012-05-14",
      city: "Karachi",
      phone: "+923001122334",
      email: "baqir@madrasa.org",
      status: "active",
      notes: "Scholar student",
    });
    // Guardian names are linked records: exported for reading, never imported as text.
    expect(result.rows[0]).not.toHaveProperty("fatherName");
  });

  it("performs clean export-to-import roundtrip on facultyTransferSchema", async () => {
    const { facultyTransferSchema } = await import("../dataTransfer/index.js");
    const faculty = {
      name: "Allama Majlisi",
      employeeId: "EMP-007",
      department: "Hadith Studies",
      designation: "Professor",
      phone: "+923331122334",
      email: "majlisi@madrasa.org",
      status: "active",
    };

    const csv = facultyTransferSchema.toExportCsv([faculty]);
    expect(csv).toContain('"Faculty Name","Employee ID"');
    expect(csv).toContain('"Allama Majlisi","EMP-007"');

    const result = facultyTransferSchema.fromImportCsv(csv);
    expect(result.missingHeaders).toHaveLength(0);
    expect(result.rows[0]).toMatchObject({
      name: "Allama Majlisi",
      employeeId: "EMP-007",
      department: "Hadith Studies",
      designation: "Professor",
      phone: "+923331122334",
      email: "majlisi@madrasa.org",
    });
  });

  it("performs clean export-to-import roundtrip on accountingTransferSchema", async () => {
    const { accountingTransferSchema } = await import("../dataTransfer/index.js");
    const account = {
      code: "1020",
      name: "Petty Cash Najaf",
      type: "asset",
      balance: 15000,
      currency: "PKR",
      status: "active",
    };

    const csv = accountingTransferSchema.toExportCsv([account]);
    expect(csv).toContain('"Account Code","Account Name"');

    const result = accountingTransferSchema.fromImportCsv(csv);
    expect(result.missingHeaders).toHaveLength(0);
    expect(result.rows[0]).toMatchObject({
      code: "1020",
      name: "Petty Cash Najaf",
      type: "asset",
      balance: "15000",
    });
  });

  it("guarantees bidirectional export-to-import roundtrip across all module schemas", () => {
    const coverage = getAllModuleTransferCoverage();
    expect(coverage).toHaveLength(19);
    for (const record of coverage) {
      const schema = getModuleTransferSchema(record.moduleId);
      expect(schema).toBeDefined();
      if (!schema) continue;

      const entity: Record<string, unknown> = {};
      for (const field of schema.fields) {
        entity[field.key] = field.sample !== undefined ? field.sample : "test";
      }

      const csv = schema.toExportCsv([entity]);
      const result = schema.fromImportCsv(csv);

      expect(result.missingHeaders).toHaveLength(0);
      expect(result.rows).toHaveLength(1);
    }
  });
});
