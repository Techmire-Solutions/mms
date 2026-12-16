import { describe, expect, it } from "vitest";
import { SessionSchema } from "@mms/contracts";
import { getFacultyAssignedClasses } from "./facultyAssignment.js";

const session = SessionSchema.parse({
  id: "session-1",
  name: "Morning Hifz",
  status: "open",
  classes: [
    {
      id: "class-1",
      name: "Tajweed A",
      facultyRoles: [
        {
          id: "role-teacher",
          systemKey: "teacher",
          sortOrder: 0,
          members: [
            { id: "member-ali", facultyId: "faculty-1", facultyName: "Ali", isPrimary: true },
            { id: "member-bilal", facultyId: "faculty-2", facultyName: "Bilal" },
          ],
        },
        {
          id: "role-volunteers",
          name: "Quran Volunteers",
          sortOrder: 1,
          members: [{ id: "member-hamza", facultyId: "faculty-3", facultyName: "Hamza" }],
        },
      ],
    },
    {
      id: "class-2",
      name: "Tajweed B",
      facultyRoles: [
        {
          id: "role-assistant",
          systemKey: "assistant_teacher",
          sortOrder: 0,
          members: [{ id: "member-ali-assistant", facultyId: "faculty-1", facultyName: "Ali" }],
        },
      ],
    },
    {
      id: "class-3",
      name: "Legacy Class",
      facultyId: "faculty-9",
      facultyName: "Ustadh Legacy",
    },
  ],
});

describe("getFacultyAssignedClasses", () => {
  it("returns a class for every role held by the faculty, not just the class lead", () => {
    const ali = getFacultyAssignedClasses("faculty-1", [session]);
    expect(ali).toHaveLength(2);
    expect(ali[0]).toMatchObject({
      classId: "class-1",
      roleSystemKey: "teacher",
      isPrimary: true,
    });
    expect(ali[1]).toMatchObject({
      classId: "class-2",
      roleSystemKey: "assistant_teacher",
      isPrimary: false,
    });
  });

  it("returns non-primary members of a class team with their role", () => {
    const bilal = getFacultyAssignedClasses("faculty-2", [session]);
    expect(bilal).toEqual([
      expect.objectContaining({
        classId: "class-1",
        roleSystemKey: "teacher",
        isPrimary: false,
      }),
    ]);
  });

  it("returns custom role names and keeps teams separate per class", () => {
    const hamza = getFacultyAssignedClasses("faculty-3", [session]);
    expect(hamza).toEqual([
      expect.objectContaining({
        classId: "class-1",
        roleName: "Quran Volunteers",
        roleSystemKey: undefined,
        isPrimary: false,
      }),
    ]);
  });

  it("falls back to a legacy class lead when no role rows exist", () => {
    const legacy = getFacultyAssignedClasses("faculty-9", [session]);
    expect(legacy).toEqual([
      expect.objectContaining({
        classId: "class-3",
        roleSystemKey: "teacher",
        isPrimary: true,
      }),
    ]);
  });

  it("returns no assignments for a faculty member outside every class team", () => {
    expect(getFacultyAssignedClasses("faculty-unassigned", [session])).toEqual([]);
  });
});
