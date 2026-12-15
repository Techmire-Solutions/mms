import { describe, expect, it } from "vitest";
import {
  accountingTransferSchema,
  applyImportDuplicatePolicy,
  createModuleTransferSchema,
  facultyDepartmentTransferSchema,
  facultyDesignationTransferSchema,
  facultyTransferSchema,
  financeTransferSchema,
  obligationsTransferSchema,
  studentsTransferSchema,
  usersTransferSchema,
} from "../dataTransfer/index.js";

describe("applyImportDuplicatePolicy", () => {
  it("allows every row and derives page-source numbers when none are supplied", () => {
    const rows = [{ name: "A" }, { name: "A" }];
    const result = applyImportDuplicatePolicy({
      rows,
      sourceRowOffset: 1,
      policy: "allow",
    });

    expect(result).toMatchObject({
      rows,
      rowNumbers: [2, 3],
      duplicates: [],
      originalTotal: 2,
    });
  });

  it("skips later duplicates by the module key and reports their source rows", () => {
    const result = applyImportDuplicatePolicy({
      rows: [
        { grNumber: "GR-1", name: "Ali" },
        { grNumber: "GR-2", name: "Zayd" },
        { grNumber: " gr-1 ", name: "Ali again" },
      ],
      rowNumbers: [2, 4, 7],
      policy: "skip",
      duplicateKey: (row) => row.grNumber?.trim().toLowerCase() || null,
    });

    expect(result.rows).toEqual([
      { grNumber: "GR-1", name: "Ali" },
      { grNumber: "GR-2", name: "Zayd" },
    ]);
    expect(result.rowNumbers).toEqual([2, 4]);
    expect(result.duplicates).toEqual([
      { row: 7, firstRow: 2, reason: "Duplicate row (matches row 2)" },
    ]);
    expect(result.originalTotal).toBe(3);
  });

  it("reports all later duplicate occurrences for a reject policy", () => {
    const result = applyImportDuplicatePolicy({
      rows: [{ code: "A" }, { code: "B" }, { code: "A" }, { code: "A" }],
      rowNumbers: [2, 3, 4, 5],
      policy: "reject",
      duplicateKey: (row) => row.code?.trim().toLowerCase() || null,
    });

    expect(result.duplicates).toEqual([
      { row: 4, firstRow: 2, reason: "Duplicate row (matches row 2)" },
      { row: 5, firstRow: 2, reason: "Duplicate row (matches row 2)" },
    ]);
    expect(result.rows).toEqual([{ code: "A" }, { code: "B" }]);
  });

  it("falls back to canonical row equality when no module key is declared", () => {
    const result = applyImportDuplicatePolicy({
      rows: [
        { name: "Ali", age: 12 },
        { age: 12, name: "Ali" },
        { name: "Ali", age: 13 },
      ],
      rowNumbers: [2, 3, 4],
      policy: "skip",
    });

    expect(result.rows).toEqual([
      { name: "Ali", age: 12 },
      { name: "Ali", age: 13 },
    ]);
    expect(result.duplicates.map((issue) => issue.row)).toEqual([3]);
  });

  it("never treats rows with a null module key as duplicates", () => {
    const result = applyImportDuplicatePolicy({
      rows: [
        { grNumber: "", name: "Ali" },
        { grNumber: " ", name: "Ali" },
      ],
      rowNumbers: [2, 3],
      policy: "skip",
      duplicateKey: (row) => row.grNumber?.trim().toLowerCase() || null,
    });

    expect(result.rows).toHaveLength(2);
    expect(result.duplicates).toEqual([]);
  });

  it("rejects misaligned source-row metadata", () => {
    expect(() =>
      applyImportDuplicatePolicy({
        rows: [{ name: "A" }],
        rowNumbers: [2, 3],
        policy: "skip",
      }),
    ).toThrow("rowNumbers must align");
  });
});

describe("transfer schema duplicate configuration", () => {
  it("defaults the policy to allow and exposes a configured key", () => {
    const schema = createModuleTransferSchema<{ name: string }>({
      moduleId: "duplicate-config-test",
      entityNounPlural: "rows",
      fields: [{ key: "name", label: "Name" }],
      duplicateKey: (row) => row.name?.trim().toLowerCase() || null,
    });

    expect(schema.duplicatePolicy).toBe("allow");
    expect(schema.duplicateKey?.({ name: "  ALI " })).toBe("ali");
  });

  it("declares the natural duplicate key on each opted-in module schema", () => {
    expect(accountingTransferSchema.duplicateKey?.({ code: " 1010 " })).toBe("1010");
    expect(facultyTransferSchema.duplicateKey?.({ employeeId: " EMP-1 " })).toBe("emp-1");
    expect(facultyDepartmentTransferSchema.duplicateKey?.({ name: " Hifz " })).toBe("hifz");
    expect(
      facultyDesignationTransferSchema.duplicateKey?.({
        department: " Hifz ",
        name: " Mudarris ",
      }),
    ).toBe("hifz|mudarris");
    expect(financeTransferSchema.duplicateKey?.({ invoiceNumber: " INV-1 " })).toBe("inv-1");
    expect(obligationsTransferSchema.duplicateKey?.({ receiptNo: " OB-1 " })).toBe("ob-1");
    expect(usersTransferSchema.duplicateKey?.({ email: " ALI@EXAMPLE.COM " })).toBe(
      "ali@example.com",
    );
  });

  it("declares a natural duplicate key on the students schema", () => {
    expect(studentsTransferSchema.duplicatePolicy).toBe("allow");
    expect(studentsTransferSchema.duplicateKey?.({ grNumber: " GR-1 " })).toBe("gr-1");
    expect(studentsTransferSchema.duplicateKey?.({})).toBeNull();
  });
});
