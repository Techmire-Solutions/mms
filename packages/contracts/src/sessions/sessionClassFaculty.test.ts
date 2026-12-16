import { describe, expect, it } from "vitest";
import {
  ClassInsertSchema,
  ClassSchema,
  getClassPrimaryFaculty,
  normalizeClassFacultyRoles,
} from "./sessionTypes.js";

describe("class faculty roles", () => {
  it("defaults class teams to an empty array", () => {
    const parsed = ClassSchema.parse({ id: "c1", name: "Hifz" });
    expect(parsed.facultyRoles).toEqual([]);
  });

  it("accepts preset and custom roles with multiple members", () => {
    const roles = ClassInsertSchema.parse({
      id: "c1",
      name: "Hifz",
      facultyRoles: [
        {
          systemKey: "teacher",
          members: [
            { facultyId: "f1", facultyName: "Ustadh Ali", isPrimary: true },
            { facultyId: "f2", facultyName: "Ustadh Bilal" },
          ],
        },
        {
          name: "Quran Volunteers",
          members: [{ facultyId: "f3", facultyName: "Hamza" }],
        },
      ],
    });
    expect(roles.facultyRoles).toHaveLength(2);
    expect(roles.facultyRoles?.[0]?.members).toHaveLength(2);
  });

  it("rejects duplicate roles, duplicate faculty, and multiple primary members", () => {
    const invalid = ClassInsertSchema.safeParse({
      id: "c1",
      name: "Hifz",
      facultyRoles: [
        { systemKey: "teacher", members: [{ facultyId: "f1", isPrimary: true }] },
        {
          systemKey: "volunteer",
          members: [{ facultyId: "f1" }, { facultyId: "f2", isPrimary: true }],
        },
        { name: "teacher" },
      ],
    });
    expect(invalid.success).toBe(false);
    const messages = invalid.success ? [] : invalid.error.issues.map((issue) => issue.message);
    expect(messages).toContain("Faculty is already assigned to this class");
    expect(messages).toContain("Only one primary teacher can be selected");
  });

  it("requires a role name or preset, and rejects a role with both", () => {
    expect(
      ClassInsertSchema.safeParse({ id: "c1", name: "Hifz", facultyRoles: [{}] }).success,
    ).toBe(false);
    expect(
      ClassInsertSchema.safeParse({
        id: "c1",
        name: "Hifz",
        facultyRoles: [{ systemKey: "teacher", name: "Teacher" }],
      }).success,
    ).toBe(false);
  });

  it("normalizes a supplied empty team as authoritative", () => {
    expect(normalizeClassFacultyRoles([], { facultyId: "f1", facultyName: "Ali" })).toEqual([]);
  });

  it("synthesizes a Teacher preset from a legacy lead instructor with stable ids", () => {
    const roles = normalizeClassFacultyRoles(undefined, {
      facultyId: "f1",
      facultyName: "Ali",
    });
    expect(roles).toHaveLength(1);
    expect(roles[0]?.systemKey).toBe("teacher");
    expect(roles[0]?.id).toBeTruthy();
    expect(roles[0]?.members[0]).toMatchObject({
      facultyId: "f1",
      facultyName: "Ali",
      isPrimary: true,
    });
    expect(roles[0]?.members[0]?.id).toBeTruthy();
    expect(getClassPrimaryFaculty(roles)).toEqual({ facultyId: "f1", facultyName: "Ali" });
  });
});
