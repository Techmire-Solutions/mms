import { describe, expect, it } from "vitest";
import { facultyImportBodySchema } from "../schemas/facultyImport.dto.js";
import { facultyTransferSchema } from "../dataTransfer/schemas/facultyTransferSchema.js";

describe("faculty import schema", () => {
  it("keeps partial update rows valid while deriving from the transfer manifest", () => {
    const result = facultyImportBodySchema.safeParse({
      rows: [{ employeeId: "EMP-1" }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects status and date values outside the manifest validators", () => {
    expect(
      facultyImportBodySchema.safeParse({
        rows: [{ employeeId: "EMP-1", status: "not-a-status" }],
      }).success,
    ).toBe(false);
    expect(
      facultyImportBodySchema.safeParse({
        rows: [{ employeeId: "EMP-1", employmentStartDate: "2024-13-40" }],
      }).success,
    ).toBe(false);
  });

  it("enforces the manifest string bounds", () => {
    expect(
      facultyImportBodySchema.safeParse({
        rows: [{ employeeId: "EMP-1", name: "x".repeat(201) }],
      }).success,
    ).toBe(false);
  });

  it("keeps validating the legacy joinDate alias through the row refinement", () => {
    expect(
      facultyImportBodySchema.safeParse({
        rows: [{ employeeId: "EMP-1", joinDate: "not-a-date" }],
      }).success,
    ).toBe(false);
    expect(
      facultyImportBodySchema.safeParse({
        rows: [{ employeeId: "EMP-1", joinDate: "2024-01-15" }],
      }).success,
    ).toBe(true);
  });

  it("shares the derived import row schema with the manifest", () => {
    expect(facultyTransferSchema.importRowSchema.safeParse({ employeeId: "EMP-1" }).success).toBe(
      true,
    );
  });
});
