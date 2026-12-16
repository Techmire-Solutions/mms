import { describe, expect, it } from "vitest";
import { ClassInsertSchema, ClassSchema } from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { validateClassDraft } from "./classDetailValidation";

const t = ((key: string, vars?: Record<string, unknown>) =>
  vars ? `${key}:${JSON.stringify(vars)}` : key) as unknown as TranslationFunction;

const validClass = () =>
  ClassSchema.parse({
    id: "c1",
    name: "Class A",
    maxStudents: 20,
    enrolled: 0,
    minAge: 10,
    maxAge: 20,
    fees: [{ id: "f1", feeType: "monthly", amount: "100" }],
  });

describe("validateClassDraft", () => {
  it("accepts a valid class", () => {
    expect(validateClassDraft(validClass(), t).errors).toEqual({});
  });

  it("returns specific messages and picks the first tab in display order (basics > people > fees > more)", () => {
    const invalid = {
      ...validClass(),
      name: "",
      minAge: 20,
      maxAge: 10,
      enrolled: 5,
      maxStudents: 2,
      schedules: [{ id: "s1", startDate: "2026-02-01", endDate: "2026-01-01" }],
      fees: [{ id: "f1", feeType: "monthly", amount: "0" }],
    };
    const result = validateClassDraft(invalid as never, t);
    expect(result.errors.name).toBe("sessions.classes.validation.nameRequired");
    expect(result.errors.maxAge).toBe("sessions.classes.validation.maxAgeBeforeMin");
    expect(result.errors.maxStudents).toBe(
      'sessions.classes.validation.capacityBelowEnrolled:{"count":5}',
    );
    expect(result.errors["fee.f1.amount"]).toBe("sessions.classes.validation.feeAmountPositive");
    expect(result.errors["schedule.s1.endDate"]).toBe(
      "sessions.classes.validation.scheduleEndBeforeStart",
    );
    expect(result.tab).toBe("basics");

    const feesVsMore = {
      ...validClass(),
      schedules: [{ id: "s1", startDate: "2026-02-01", endDate: "2026-01-01" }],
      fees: [{ id: "f1", feeType: "monthly", amount: "0" }],
    };
    expect(validateClassDraft(feesVsMore as never, t).tab).toBe("fees");
  });

  it("rejects empty, duplicate, and invalid sections on the people tab", () => {
    const invalid = {
      ...validClass(),
      sections: [
        { id: "sec-a", name: "A", capacity: 30, room: "", status: "active" },
        { id: "sec-b", name: "a", capacity: -1, room: "x".repeat(101), status: "active" },
        { id: "sec-c", name: "", capacity: 20, room: "", status: "active" },
      ],
    };
    const result = validateClassDraft(invalid as never, t);
    expect(result.errors["section.sec-b.name"]).toBe(
      'sessions.classes.validation.sectionNameDuplicate:{"name":"a"}',
    );
    expect(result.errors["section.sec-c.name"]).toBe(
      "sessions.classes.validation.sectionNameRequired",
    );
    expect(result.errors["section.sec-b.capacity"]).toBe(
      "sessions.classes.validation.sectionCapacityInvalid",
    );
    expect(result.errors["section.sec-b.room"]).toBe(
      "sessions.classes.validation.sectionRoomTooLong",
    );
    expect(result.tab).toBe("people");
  });

  it("rejects invalid timetable periods and schedule dates on the more tab", () => {
    const invalid = {
      ...validClass(),
      schedules: [{ id: "s1", startDate: "not-a-date", endDate: "2026-02-31" }],
      timetables: [
        {
          id: "tt1",
          date: "2026-01-01",
          periods: [{ id: "p1", startTime: "10:00", endTime: "09:00", subject: "Fiqh" }],
        },
      ],
    };
    const result = validateClassDraft(invalid as never, t);
    expect(result.errors["schedule.s1.startDate"]).toBe("sessions.classes.validation.invalidDate");
    expect(result.errors["schedule.s1.endDate"]).toBe("sessions.classes.validation.invalidDate");
    expect(result.errors["period.p1.time"]).toBe("sessions.classes.validation.periodInvalid");
    expect(result.tab).toBe("more");
  });

  it("keeps schema-owned bounds in parity with ClassInsertSchema", () => {
    const cases = [
      {
        draft: { ...validClass(), sections: [{ id: "sec-x", name: "A", capacity: -1 }] },
        key: "section.sec-x.capacity",
        expected: "sessions.classes.validation.sectionCapacityInvalid",
      },
      {
        draft: {
          ...validClass(),
          discounts: [{ id: "d-x", discountType: "sibling", percentage: 101 }],
        },
        key: "discount.d-x.percentage",
        expected: "sessions.classes.validation.discountPctRange",
      },
      {
        draft: { ...validClass(), scholarships: [{ id: "sch-x", percentage: -5 }] },
        key: "scholarshipPercentage",
        expected: "sessions.classes.validation.scholarshipPctRange",
      },
      {
        draft: {
          ...validClass(),
          refreshments: [{ id: "r-x", date: "2026-01-01", item: "Tea", quantity: -1 }],
        },
        key: "refreshment.r-x.amount",
        expected: "sessions.classes.validation.refreshmentInvalid",
      },
    ];
    for (const { draft, key, expected } of cases) {
      expect(ClassInsertSchema.safeParse(draft).success, key).toBe(false);
      expect(validateClassDraft(draft as never, t).errors[key], key).toBe(expected);
    }
  });

  it("maps class faculty role/member errors to the people tab with specific messages", () => {
    const invalid = {
      ...validClass(),
      facultyRoles: [
        {
          id: "role-a",
          name: "",
          sortOrder: 0,
          members: [{ id: "mem-a", facultyId: "f1", facultyName: "Ali", isPrimary: true }],
        },
        {
          id: "role-b",
          name: "Volunteers",
          sortOrder: 1,
          members: [
            { id: "mem-b", facultyId: "f1", facultyName: "Ali", isPrimary: false },
            { id: "mem-c", facultyId: "f2", facultyName: "Bilal", isPrimary: true },
          ],
        },
      ],
    };
    const result = validateClassDraft(invalid as never, t);
    expect(result.errors["facultyRoles.role-a.name"]).toBe(
      "sessions.classes.validation.roleNameRequired",
    );
    expect(result.errors["facultyRoles.role-b.members.mem-b.facultyId"]).toBe(
      "sessions.classes.validation.facultyMemberDuplicate",
    );
    expect(result.errors["facultyRoles.role-b.members.mem-c.isPrimary"]).toBe(
      "sessions.classes.validation.singlePrimaryOnly",
    );
    expect(result.tab).toBe("people");
  });
});
