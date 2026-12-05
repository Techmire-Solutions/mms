import { describe, expect, it } from "vitest";
import {
  DEFAULT_STUDENT_COLUMN_REGISTRY,
  STUDENT_SORT_FIELDS,
  STUDENT_SORT_FIELD_SET,
} from "./studentDirectoryColumns.js";

describe("DEFAULT_STUDENT_COLUMN_REGISTRY", () => {
  it("opens a new directory with the five essential Work columns", () => {
    expect(
      DEFAULT_STUDENT_COLUMN_REGISTRY.filter((column) => column.enabled).map(
        (column) => column.key,
      ),
    ).toEqual(["name", "grNumber", "phone", "email", "status"]);
  });

  it("keeps gender, DOB, parents, and registered date available but opt-in", () => {
    const disabled = new Set(
      DEFAULT_STUDENT_COLUMN_REGISTRY.filter((column) => !column.enabled).map(
        (column) => column.key,
      ),
    );
    for (const key of ["gender", "dob", "parents", "registeredDate"]) {
      expect(disabled.has(key)).toBe(true);
    }
  });
});

describe("STUDENT_SORT_FIELDS", () => {
  it("is the single allowlist for both server and client sorting", () => {
    expect(STUDENT_SORT_FIELDS).toContain("studentId");
    expect(STUDENT_SORT_FIELDS).toContain("updatedAt");
    expect(STUDENT_SORT_FIELD_SET.has("studentId")).toBe(true);
    expect(STUDENT_SORT_FIELD_SET.size).toBe(STUDENT_SORT_FIELDS.length);
  });
});
