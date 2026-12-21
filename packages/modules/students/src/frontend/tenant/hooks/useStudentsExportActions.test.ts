import { describe, expect, it } from "vitest";
import { studentsTransferSchema, type StudentsSettings } from "@mms/contracts";
import { allStudentsExportColumns } from "./useStudentsExportActions";

describe("allStudentsExportColumns", () => {
  it("writes every importable field with the import template's headers", () => {
    const columns = allStudentsExportColumns();
    const labels = columns.map((column) => column.label);
    for (const header of studentsTransferSchema.templateColumns.map((column) => column.header)) {
      expect(labels).toContain(header);
    }
    expect(columns.map((column) => column.id)).not.toContain("sessions");
  });

  it("adds Setup custom fields after the standard columns", () => {
    const settings = {
      fields: {
        basic: [
          { key: "contactId", label: "Student Contact" },
          { key: "contactRelationships", label: "Relationships" },
        ],
        custom: [{ key: "hifzLevel", label: "Hifz Level" }],
      },
    } as unknown as StudentsSettings;
    const columns = allStudentsExportColumns(settings);
    expect(columns.at(-1)).toEqual({ id: "hifzLevel", label: "Hifz Level" });
    // The linked contact's id and relationship links are not readable export cells.
    expect(columns.map((column) => column.id)).not.toContain("contactId");
    expect(columns.map((column) => column.id)).not.toContain("contactRelationships");
  });
});
