import { describe, expect, it } from "vitest";
import { mapCsvGridToObjects, parseCsvRows } from "@mms/contracts";
import { buildFailedRowsCsv } from "./moduleCsvImportFailedRows";

const mappings = [
  { key: "name", header: "Full Name" },
  { key: "phone", header: "Phone Number" },
];

describe("buildFailedRowsCsv", () => {
  it("adds an Import Error column with each failed row's reasons", () => {
    const payload = buildFailedRowsCsv({
      errors: [
        { row: 3, reason: "Sara: phones.0.number: must be 10 digits" },
        { row: 3, reason: "Sara: CNIC already belongs to another contact" },
      ],
      mappings,
      moduleId: "contacts",
      parsedRows: [
        { name: "Ali", phone: "03001234567" },
        { name: "Sara", phone: "300" },
      ],
      parsedRowNumbers: [2, 3],
    });
    expect(payload).not.toBeNull();
    const grid = parseCsvRows(payload?.csvContent ?? "");
    expect(grid[0]).toEqual(["Full Name", "Phone Number", "Import Error"]);
    expect(grid).toHaveLength(2);
    expect(grid[1]?.[0]).toBe("Sara");
    expect(grid[1]?.[2]).toBe(
      "Row 3: Sara: phones.0.number: must be 10 digits | Sara: CNIC already belongs to another contact",
    );
  });

  it("returns null when nothing failed", () => {
    expect(
      buildFailedRowsCsv({
        errors: [],
        mappings,
        moduleId: "contacts",
        parsedRows: [{ name: "Ali", phone: "1" }],
        parsedRowNumbers: [2],
      }),
    ).toBeNull();
  });

  it("still lists a failed row the parser could not map, with its reason", () => {
    const result = buildFailedRowsCsv({
      errors: [{ row: 9, reason: "x" }],
      mappings,
      moduleId: "contacts",
      parsedRows: [{ name: "Ali", phone: "1" }],
      parsedRowNumbers: [2],
    });
    expect(result?.csvContent).toContain('"Row 9: x"');
  });

  it("re-imports the fixed file without flagging the Import Error column", () => {
    const result = mapCsvGridToObjects(
      [
        ["Full Name", "Phone Number", "Import Error"],
        ["Sara", "03001234567", "Row 3: fixed"],
      ],
      mappings,
    );
    expect(result.unexpectedHeaders).toEqual([]);
    expect(result.rows).toEqual([{ name: "Sara", phone: "03001234567" }]);
  });
});
