import { describe, expect, it } from "vitest";
import { ClassSchema } from "@mms/contracts";
import { collectClassChildRows, emptyClassChildRows } from "./sessionRepositoryClassChildren.js";

describe("class faculty child row collection", () => {
  it("collects role and member rows in role/member order with their ids and primary flag", () => {
    const sessionClass = ClassSchema.parse({
      id: "class-1",
      name: "Hifz 1",
      facultyRoles: [
        {
          id: "role-teacher",
          systemKey: "teacher",
          sortOrder: 0,
          members: [
            {
              id: "member-ali",
              facultyId: "faculty-ali",
              facultyName: "Ustadh Ali",
              isPrimary: true,
            },
            {
              id: "member-bilal",
              facultyId: "faculty-bilal",
              facultyName: "Ustadh Bilal",
            },
          ],
        },
        {
          id: "role-custom",
          name: "Volunteers",
          sortOrder: 1,
          members: [{ id: "member-hamza", facultyId: "faculty-hamza", facultyName: "Hamza" }],
        },
      ],
    });
    const rows = emptyClassChildRows();
    collectClassChildRows(rows, "tenant-a", "class-1", sessionClass);

    expect(rows.facultyRoles).toEqual([
      expect.objectContaining({
        id: "role-teacher",
        workspaceSubdomain: "tenant-a",
        sessionClassId: "class-1",
        systemKey: "teacher",
        name: null,
        sortOrder: 0,
      }),
      expect.objectContaining({
        id: "role-custom",
        sessionClassId: "class-1",
        systemKey: null,
        name: "Volunteers",
        sortOrder: 1,
      }),
    ]);
    expect(rows.facultyMembers).toHaveLength(3);
    expect(rows.facultyMembers[0]).toEqual(
      expect.objectContaining({
        id: "member-ali",
        roleId: "role-teacher",
        facultyId: "faculty-ali",
        facultyName: "Ustadh Ali",
        isPrimary: true,
      }),
    );
    expect(rows.facultyMembers[1]).toEqual(
      expect.objectContaining({ id: "member-bilal", roleId: "role-teacher", isPrimary: false }),
    );
    expect(rows.facultyMembers[2]).toEqual(
      expect.objectContaining({ id: "member-hamza", roleId: "role-custom" }),
    );
  });
});
