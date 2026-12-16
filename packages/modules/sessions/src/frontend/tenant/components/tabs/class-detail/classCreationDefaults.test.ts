import { describe, expect, it } from "vitest";
import { ClassSchema, type Class } from "../../../lib/sessionsData";
import { createClassCreationSeed, suggestUniqueClassName } from "./classCreationDefaults";

function latestClass(overrides: Record<string, unknown> = {}): Class {
  return ClassSchema.parse({
    id: "cls-1",
    name: "Class A",
    gender: "male",
    minAge: 8,
    maxAge: 12,
    maxStudents: 30,
    room: "Room 1",
    facultyId: "fac-1",
    facultyName: "Ustadh Ali",
    facultyRoles: [
      {
        id: "role-1",
        systemKey: "teacher",
        sortOrder: 0,
        members: [{ id: "mem-1", facultyId: "fac-1", facultyName: "Ustadh Ali", isPrimary: true }],
      },
      {
        id: "role-2",
        name: "Volunteers",
        sortOrder: 1,
        members: [{ id: "mem-2", facultyId: "fac-2", facultyName: "Ustadh Bilal" }],
      },
    ],
    enrollmentDeadline: "2026-01-10",
    dropDeadline: "2026-02-01",
    programId: "prog-1",
    fees: [{ id: "fee-1", feeType: "monthly", amount: 500 }],
    schedules: [
      { id: "sch-1", scheduleType: "daily", startDate: "2026-01-01", endDate: "2026-06-30" },
    ],
    budgets: [{ id: "bud-1", budgetType: "income", detail: "Tuition", amount: 1000 }],
    discounts: [{ id: "dis-1", discountType: "sibling", percentage: 10 }],
    refreshments: [
      {
        id: "ref-1",
        date: "2026-02-01",
        item: "Milk",
        quantity: 2,
        pricePerUnit: 50,
        paidAmount: 0,
      },
    ],
    timetables: [
      {
        id: "tt-1",
        date: "2026-02-02",
        periods: [
          {
            id: "per-1",
            startTime: "08:00",
            endTime: "09:00",
            subject: "Fiqh",
            facultyId: "fac-1",
            assistantFacultyIds: ["fac-2"],
          },
        ],
      },
    ],
    scholarships: [
      {
        id: "schol-1",
        percentage: 25,
        expiryDate: "2026-03-01",
        eligibility: { id: "elg-1", orphan: true, familyMembers: 4, residence: "rental" },
      },
    ],
    sections: [
      {
        id: "sec-1",
        name: "A",
        capacity: 15,
        room: "Room 1",
        status: "active",
        classTeacherId: "fac-1",
        classTeacherName: "Ustadh Ali",
        enrolled: 10,
      },
    ],
    ...overrides,
  });
}

describe("suggestUniqueClassName", () => {
  it("keeps the seed name when the session has no such class", () => {
    expect(suggestUniqueClassName("Class A", [])).toBe("Class A");
    expect(suggestUniqueClassName("  Class   A ", ["Class B"])).toBe("Class A");
  });

  it("numbers a copy so the session's unique class name still holds", () => {
    expect(suggestUniqueClassName("Class A", ["Class A"])).toBe("Class A 2");
    expect(suggestUniqueClassName("Class A", ["Class A", "Class A 2"])).toBe("Class A 3");
    expect(suggestUniqueClassName("Class 2", ["Class 2"])).toBe("Class 3");
  });

  it("keeps a maximum-length name unique instead of looping on the same truncated value", () => {
    const long = "C".repeat(255);
    const suggested = suggestUniqueClassName(long, [long]);

    expect(suggested).toHaveLength(255);
    expect(suggested).toContain(" 2");
    expect(suggested.toLowerCase()).not.toBe(long.toLowerCase());
  });

  it("compares names case- and whitespace-insensitively, like the DB index", () => {
    expect(suggestUniqueClassName("CLASS b", ["  class   b "])).toBe("CLASS b 2");
  });
});

describe("createClassCreationSeed", () => {
  it("uses the standard blank form when the session has no class yet", () => {
    const seed = createClassCreationSeed(null, []);

    expect(seed.id).toBeTruthy();
    expect(seed.name).toBe("");
    expect(seed.minAge).toBe(0);
    expect(seed.maxAge).toBe(0);
    expect(seed.fees).toEqual([]);
    expect(seed.timetables).toEqual([]);
  });

  it("pre-fills from the most recent class and keeps every field editable", () => {
    const seed = createClassCreationSeed(latestClass(), ["Class A"]);

    expect(seed.id).not.toBe("cls-1");
    expect(seed.name).toBe("Class A 2");
    expect(seed).toMatchObject({
      gender: "male",
      minAge: 8,
      maxAge: 12,
      maxStudents: 30,
      room: "Room 1",
      facultyId: "fac-1",
      facultyName: "Ustadh Ali",
      enrollmentDeadline: "2026-01-10",
      dropDeadline: "2026-02-01",
      programId: "prog-1",
      enrolled: 0,
    });
  });

  it("mints new ids for every nested row and re-points their parent references", () => {
    const seed = createClassCreationSeed(latestClass(), ["Class A"]);

    expect(seed.fees[0].id).not.toBe("fee-1");
    expect(seed.fees[0].classId).toBe(seed.id);
    expect(seed.schedules[0].id).not.toBe("sch-1");
    expect(seed.schedules[0].classId).toBe(seed.id);
    expect(seed.budgets[0].id).not.toBe("bud-1");
    expect(seed.discounts[0].id).not.toBe("dis-1");
    expect(seed.refreshments[0].id).not.toBe("ref-1");
    expect(seed.refreshments[0].classId).toBe(seed.id);

    const timetable = seed.timetables[0];
    expect(timetable.id).not.toBe("tt-1");
    expect(timetable.classId).toBe(seed.id);
    expect(timetable.periods[0].id).not.toBe("per-1");
    expect(timetable.periods[0].timetableId).toBe(timetable.id);
    expect(timetable.periods[0].assistantFacultyIds).toEqual(["fac-2"]);

    const scholarship = seed.scholarships[0];
    expect(scholarship.id).not.toBe("schol-1");
    expect(scholarship.classId).toBe(seed.id);
    expect(scholarship.eligibility?.id).not.toBe("elg-1");
    expect(scholarship.scholarshipEligibilityId).toBe(scholarship.eligibility?.id);

    expect(seed.facultyRoles).toHaveLength(2);
    expect(seed.facultyRoles[0]?.id).not.toBe("role-1");
    expect(seed.facultyRoles[0]?.members[0]?.id).not.toBe("mem-1");
    expect(seed.facultyRoles[0]?.members[0]).toMatchObject({
      facultyId: "fac-1",
      isPrimary: true,
    });
    expect(seed.facultyRoles[1]).toMatchObject({ name: "Volunteers" });
    expect(seed.facultyId).toBe("fac-1");

    const section = seed.sections?.[0];
    expect(section?.id).not.toBe("sec-1");
    expect(section?.classId).toBe(seed.id);
    // Derived section projections are re-resolved by the server.
    expect(section?.classTeacherId).toBeUndefined();
    expect(section?.classTeacherName).toBeUndefined();
    expect(section?.enrolled).toBeUndefined();
  });

  it("does not mutate the class it copies", () => {
    const latest = latestClass();
    const before = JSON.stringify(latest);

    createClassCreationSeed(latest, ["Class A"]);

    expect(JSON.stringify(latest)).toBe(before);
  });
});
