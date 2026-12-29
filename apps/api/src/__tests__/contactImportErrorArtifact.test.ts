import { describe, expect, it, vi } from "vitest";

vi.mock("../services/exportArtifactService.js", () => ({ saveExportArtifact: vi.fn() }));

import { buildContactImportErrorsCsv } from "../services/contactImportErrorArtifact.js";

/** Data lines as cell arrays (every cell is quoted by `buildCsvContent`). */
function cells(csv: string): string[][] {
  return csv
    .replace(/^\uFEFF/, "")
    .split("\n")
    .map((line) => line.slice(1, -1).split('","'));
}

describe("buildContactImportErrorsCsv", () => {
  it("names each reported row's own contact when the file check left gaps", () => {
    // Rows 3 and 4 were dropped before queueing: the job holds file rows 2, 5 and 6.
    const csv = buildContactImportErrorsCsv(
      {
        sourceRowOffset: 1,
        rowNumbers: [2, 5, 6],
        contacts: [
          { name: "Test Person One", phones: [{ number: "3001234567", isPrimary: true }] },
          { name: "Test Person Two", emails: [{ address: "two@example.test" }] },
          { firstName: "Test", lastName: "Three" },
        ],
      },
      [
        { row: 5, reason: "Already exists: Test Person Two — skipped", kind: "duplicate" },
        { row: 6, reason: "Test Three: invalid phone" },
        { row: 3, reason: "Missing name" },
      ],
    );
    const [header, ...rows] = cells(csv);
    expect(header).toEqual(["Row", "Status", "Full Name", "Phone", "Email", "Reason"]);
    // Real failures first, then rows already saved.
    expect(rows).toEqual([
      ["6", "Failed", "Test Three", "", "", "Test Three: invalid phone"],
      ["3", "Failed", "", "", "", "Missing name"],
      [
        "5",
        "Already saved (skipped)",
        "Test Person Two",
        "",
        "two@example.test",
        "Already exists: Test Person Two — skipped",
      ],
    ]);
  });

  it("starts with a UTF-8 byte-order mark so Excel keeps the dash readable", () => {
    const csv = buildContactImportErrorsCsv({ contacts: [{ name: "A" }] }, [
      { row: 1, reason: "x — y" },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });

  it("falls back to the offset the job uses when row numbers are absent", () => {
    const csv = buildContactImportErrorsCsv(
      { sourceRowOffset: 1, contacts: [{ name: "First" }, { name: "Second" }] },
      [{ row: 3, reason: "bad" }],
    );
    expect(cells(csv)[1]).toEqual(["3", "Failed", "Second", "", "", "bad"]);
  });
});
