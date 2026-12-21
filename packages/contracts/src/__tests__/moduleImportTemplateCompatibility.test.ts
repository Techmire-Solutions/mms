import { describe, expect, it } from "vitest";
import {
  buildImportTemplateSheets,
  contactsTransferSchema,
  studentsTransferSchema,
} from "../dataTransfer/index.js";

const labels = {
  column: "Column",
  required: "Required",
  format: "Format",
  example: "Example",
  yes: "Mandatory",
  no: "Optional",
  freeText: "Text",
};

describe("module import templates", () => {
  it.each([
    ["contacts", contactsTransferSchema],
    ["students", studentsTransferSchema],
  ] as const)("%s: the downloaded template's sample row imports without errors", (_, schema) => {
    const result = schema.fromImportCsv(schema.generateTemplate());

    expect(result.missingHeaders).toEqual([]);
    expect(result.rowErrors).toEqual([]);
    expect(result.rows).toHaveLength(1);
  });

  it.each([
    ["contacts", contactsTransferSchema],
    ["students", studentsTransferSchema],
  ] as const)("%s: every template column has a sample and an instruction line", (_, schema) => {
    const { data, instructions } = buildImportTemplateSheets(schema.templateColumns, labels);

    expect(data[0]).toEqual(schema.templateColumns.map((column) => column.header));
    expect(data).toHaveLength(2);
    expect(instructions).toHaveLength(schema.templateColumns.length + 1);
    const required = instructions.slice(1).filter((line) => line[1] === "Mandatory");
    // Mandatory columns are listed first.
    expect(instructions.slice(1, required.length + 1)).toEqual(required);
    expect(required.map((line) => line[0])).toContain(
      schema === studentsTransferSchema ? "Student Name" : "Full Name",
    );
  });

  it("students GR Number is optional because it is generated when blank", () => {
    const gr = studentsTransferSchema.templateColumns.find((col) => col.header === "GR Number");
    expect(gr?.required).toBeFalsy();
  });
});
