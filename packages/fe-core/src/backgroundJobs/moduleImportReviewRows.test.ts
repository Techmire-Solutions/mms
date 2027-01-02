import { describe, expect, it } from "vitest";
import { mapCsvGridToObjects, parseCsvRows } from "@mms/contracts";
import { buildImportReviewRowsCsv, collectImportReviewNotes } from "./moduleImportReviewRows";

const t = ((key: string, params?: Record<string, string | number>) =>
  `${key}:${JSON.stringify(params ?? {})}`) as Parameters<typeof collectImportReviewNotes>[0]["t"];

const grid = [
  ["Full Name", "Phone Number", "Import Note"],
  ["Ali Raza", "03001234567", "old note"],
  ["Sara Khan", "03007654321", ""],
  ["Ali Raza", "03001234567", ""],
  ["Bad Row", "abc", ""],
];

describe("import review rows download", () => {
  it("given saved, repeated and failing rows, should give back those rows as typed with a note each", () => {
    // Arrange
    const notes = collectImportReviewNotes({
      fileErrors: [],
      preflightErrors: [{ row: 5, reason: "Invalid phone" }],
      existingMatches: [
        { row: 2, existingId: "c1", existingLabel: "Ali Raza", matchedOn: "Name with phone" },
      ],
      duplicates: [{ row: 4, firstRow: 2, reason: "Duplicate row (matches row 2)" }],
      t,
    });

    // Act
    const csv = buildImportReviewRowsCsv(grid, notes);
    const rows = parseCsvRows(csv ?? "");

    // Assert: new row 3 is left out, the old note column is replaced, cells are as typed.
    expect(rows[0]).toEqual(["Full Name", "Phone Number", "Import Note"]);
    expect(rows.slice(1).map((row) => row.slice(0, 2))).toEqual([
      ["Ali Raza", "03001234567"],
      ["Ali Raza", "03001234567"],
      ["Bad Row", "abc"],
    ]);
    expect(rows[1]?.[2]).toContain("module.import.review.existingRow");
    expect(rows[3]?.[2]).toContain("Invalid phone");
  });

  it("given the download imported again, should read its rows without unknown columns", () => {
    const notes = new Map([[2, ["Row 2: matches Ali Raza"]]]);
    const csv = buildImportReviewRowsCsv(grid, notes) ?? "";
    const result = mapCsvGridToObjects(parseCsvRows(csv), [
      { key: "name", header: "Full Name" },
      { key: "phone", header: "Phone Number" },
    ]);
    expect(result.unexpectedHeaders).toEqual([]);
    expect(result.rows).toEqual([{ name: "Ali Raza", phone: "03001234567" }]);
  });

  it("given only new rows, should have nothing to download", () => {
    expect(buildImportReviewRowsCsv(grid, new Map())).toBeNull();
  });
});
