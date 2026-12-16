import { describe, expect, it } from "vitest";
import type { FacultyMember } from "@mms/contracts";
import type { Class } from "../../../lib/sessionsData";
import { EMPTY_CLASS } from "./classDetailDraftDefaults";
import {
  addFacultyMember,
  addFacultyRole,
  assignQuickClassTeacher,
  normalizeClassFacultyRolesForSave,
  removeFacultyMember,
  setPrimaryFacultyMember,
} from "./useClassFacultyRoles";

const ali: FacultyMember = { id: "f1", contactId: "c1", name: "Ustadh Ali", status: "active" };
const bilal: FacultyMember = { id: "f2", contactId: "c2", name: "Ustadh Bilal", status: "active" };
const allFaculty = [ali, bilal];

describe("useClassFacultyRoles helpers", () => {
  it("assignQuickClassTeacher creates a teacher role and marks the selected faculty primary in one step", () => {
    const next = assignQuickClassTeacher([], "f1", allFaculty);
    expect(next).toHaveLength(1);
    expect(next[0]?.systemKey).toBe("teacher");
    expect(next[0]?.members).toHaveLength(1);
    expect(next[0]?.members[0]).toMatchObject({
      facultyId: "f1",
      facultyName: "Ustadh Ali",
      isPrimary: true,
    });
  });

  it("assignQuickClassTeacher promotes an existing member without creating duplicates", () => {
    const seeded: Class["facultyRoles"] = [
      {
        id: "r1",
        systemKey: "teacher",
        sortOrder: 0,
        members: [{ id: "m1", facultyId: "f1", facultyName: "Ustadh Ali", isPrimary: true }],
      },
      {
        id: "r2",
        systemKey: "assistant_teacher",
        sortOrder: 1,
        members: [{ id: "m2", facultyId: "f2", facultyName: "Ustadh Bilal", isPrimary: false }],
      },
    ];
    const next = assignQuickClassTeacher(seeded, "f2", allFaculty);
    expect(next.flatMap((r) => r.members ?? [])).toHaveLength(2);
    expect(next[0]?.members[0]?.isPrimary).toBe(false);
    expect(next[1]?.members[0]?.isPrimary).toBe(true);
  });

  it("assignQuickClassTeacher with empty facultyId clears an auto-added lone teacher", () => {
    const seeded = assignQuickClassTeacher([], "f1", allFaculty);
    const cleared = assignQuickClassTeacher(seeded, "", allFaculty);
    expect(cleared).toEqual([]);
  });

  it("assignQuickClassTeacher replaces a lone teacher when switching in one click", () => {
    const first = assignQuickClassTeacher([], "f1", allFaculty);
    const switched = assignQuickClassTeacher(first, "f2", allFaculty);
    expect(switched).toHaveLength(1);
    expect(switched[0]?.members.map((m) => [m.facultyId, m.isPrimary])).toEqual([["f2", true]]);
  });

  it("assignQuickClassTeacher preserves existing co-teachers and promotes/adds the new primary", () => {
    const multi: Class["facultyRoles"] = [
      {
        id: "r1",
        systemKey: "teacher",
        sortOrder: 0,
        members: [
          { id: "m1", facultyId: "f1", facultyName: "Ustadh Ali", isPrimary: true },
          { id: "m2", facultyId: "f2", facultyName: "Ustadh Bilal", isPrimary: false },
        ],
      },
    ];
    const switched = assignQuickClassTeacher(multi, "f2", allFaculty);
    expect(switched[0]?.members.map((m) => [m.facultyId, m.isPrimary])).toEqual([
      ["f1", false],
      ["f2", true],
    ]);
  });

  it("adds roles/members, promotes remaining primary on remove, and normalizes for save", () => {
    const added = addFacultyRole([], "teacher", "");
    expect(added.error).toBeUndefined();
    const withAli = addFacultyMember(added.roles, added.roles[0].id, "f1", allFaculty);
    const withBilal = addFacultyMember(withAli, added.roles[0].id, "f2", allFaculty);
    expect(withBilal[0]?.members[0]?.isPrimary).toBe(true);

    const swapped = setPrimaryFacultyMember(
      withBilal,
      added.roles[0].id,
      withBilal[0].members[1].id,
    );
    expect(swapped[0]?.members.map((m) => m.isPrimary)).toEqual([false, true]);

    const removed = removeFacultyMember(swapped, added.roles[0].id, swapped[0].members[1].id);
    expect(removed[0]?.members[0]?.isPrimary).toBe(true);

    const saved = normalizeClassFacultyRolesForSave(removed, EMPTY_CLASS, allFaculty);
    expect(saved.facultyId).toBe("f1");
    expect(saved.facultyName).toBe("Ustadh Ali");
  });
});
