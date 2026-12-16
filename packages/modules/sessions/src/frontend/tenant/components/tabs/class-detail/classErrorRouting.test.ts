import { describe, expect, it } from "vitest";
import { classErrorDisclosure, classErrorElementId, classErrorTab } from "./classErrorRouting";

describe("classErrorRouting", () => {
  it("routes every error key family to the right 4-tab id", () => {
    expect(classErrorTab("name")).toBe("basics");
    expect(classErrorTab("maxAge")).toBe("basics");
    expect(classErrorTab("maxStudents")).toBe("basics");
    expect(classErrorTab("facultyRoles.r1.name")).toBe("people");
    expect(classErrorTab("section.s1.name")).toBe("people");
    expect(classErrorTab("fee.f1.amount")).toBe("fees");
    expect(classErrorTab("discount.d1.percentage")).toBe("fees");
    expect(classErrorTab("schedule.sch1.endDate")).toBe("more");
    expect(classErrorTab("period.p1.time")).toBe("more");
    expect(classErrorTab("budget.b1.amount")).toBe("more");
    expect(classErrorTab("refreshment.rf1.amount")).toBe("more");
    expect(classErrorTab("scholarshipPercentage")).toBe("more");
  });

  it("identifies which collapsible disclosure holds a given error key", () => {
    expect(classErrorDisclosure("name")).toBeUndefined();
    expect(classErrorDisclosure("minAge")).toBe("admissionRules");
    expect(classErrorDisclosure("maxAge")).toBe("admissionRules");
    expect(classErrorDisclosure("maxStudents")).toBe("admissionRules");
    expect(classErrorDisclosure("schedule.s1.startDate")).toBe("schedule");
    expect(classErrorDisclosure("period.p1.time")).toBe("schedule");
    expect(classErrorDisclosure("budget.b1.amount")).toBe("budget");
    expect(classErrorDisclosure("refreshment.r1.amount")).toBe("budget");
    expect(classErrorDisclosure("scholarshipPercentage")).toBe("scholarship");
  });

  it("maps error keys including schedule dates and scholarship percentage to element ids", () => {
    expect(classErrorElementId("name")).toBe("class-name");
    expect(classErrorElementId("maxAge")).toBe("class-max-age");
    expect(classErrorElementId("maxStudents")).toBe("class-capacity");
    expect(classErrorElementId("schedule.s1.startDate")).toBe("schedule-start-s1");
    expect(classErrorElementId("schedule.s1.endDate")).toBe("schedule-end-s1");
    expect(classErrorElementId("period.p1.time")).toBe("period-subject-p1");
    expect(classErrorElementId("fee.f1.amount")).toBe("fee-amount-f1");
    expect(classErrorElementId("discount.d1.percentage")).toBe("discount-pct-d1");
    expect(classErrorElementId("budget.b1.amount")).toBe("budget-amount-b1");
    expect(classErrorElementId("refreshment.r1.amount")).toBe("refreshment-price-r1");
    expect(classErrorElementId("scholarshipPercentage")).toBe("sch-pct");
  });
});
