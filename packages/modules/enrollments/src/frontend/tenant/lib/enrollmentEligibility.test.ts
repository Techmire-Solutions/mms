import { describe, expect, it } from "vitest";
import type { Class, Session, Student } from "@mms/contracts";
import { classIneligibleReasons, runFullEligibility, suggestClass } from "./enrollmentEligibility";
import { canProceedEnrollmentStep } from "./enrollmentWizardCanProceed";

const cls = (over: Partial<Class>) =>
  ({ id: "c", name: "C", gender: "mixed", minAge: 0, maxAge: 0, ...over }) as Class;
const sessionOf = (...classes: Class[]) =>
  ({ id: "s", name: "S", startDate: "2020-01-01", classes }) as unknown as Session;
const student = (over: Partial<Student>) => ({ id: "st", gender: "male", ...over }) as Student;
const status = (who: Student, session: Session, id: string) =>
  runFullEligibility(who, session, session.classes[0] ?? null, null).find((row) => row.id === id)
    ?.status;

describe("wizard eligibility matches the server", () => {
  it("measures age on the session start, not today", () => {
    const session = sessionOf(cls({ minAge: 5, maxAge: 8 }));
    // Seven when the session started, well over eight today.
    const who = student({ dob: "2012-06-01" });
    expect(classIneligibleReasons(who, session, session.classes[0]!)).toEqual([]);
    expect(status(who, session, "age")).toBe("pass");
  });

  it("prefers the class's own age day", () => {
    const target = cls({ minAge: 9, maxAge: 9, ageCalculationDate: "2022-01-01" });
    const who = student({ dob: "2012-06-01" });
    expect(classIneligibleReasons(who, sessionOf(target), target)).toEqual([]);
  });

  it("treats 0 as no age limit and no seat limit", () => {
    const session = sessionOf(cls({ enrolled: 45, maxStudents: 0 }));
    const who = student({ dob: "1970-01-01" });
    expect(status(who, session, "age")).toBe("pass");
    expect(status(who, session, "capacity")).toBe("pass");
  });

  it("lets a student without a date of birth continue with a warning", () => {
    const session = sessionOf(cls({ minAge: 5, maxAge: 8 }));
    expect(suggestClass(student({ dob: "" }), session)?.id).toBe("c");
    expect(status(student({ dob: "" }), session, "age")).toBe("warn");
  });

  it("suggests an accepting class with a free seat first", () => {
    const session = sessionOf(
      cls({ id: "girls", gender: "female" }),
      cls({ id: "full", maxStudents: 1, enrolled: 1 }),
      cls({ id: "free" }),
    );
    expect(suggestClass(student({ dob: "2012-06-01" }), session)?.id).toBe("free");
  });

  it("stops the class step when the chosen class would be refused", () => {
    const step = {
      step: 3,
      hasStudent: true,
      hasSession: true,
      eligibilityPassed: true,
      classInfo: cls({}),
      placement: { sectionId: "", rollNo: "" },
      feeReady: false,
    };
    expect(canProceedEnrollmentStep(step)).toBe(true);
    expect(canProceedEnrollmentStep({ ...step, classEligible: false })).toBe(false);
  });
});
