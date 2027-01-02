import { describe, expect, it } from "vitest";
import { studentFamilyContactIds, studentsShareFamily } from "./studentFamily.js";

describe("studentFamilyContactIds", () => {
  it("lists guardian, father, mother without blanks or repeats", () => {
    expect(
      studentFamilyContactIds({ motherContactId: 3, fatherContactId: "1", guardianContactId: "1" }),
    ).toEqual(["1", "3"]);
    expect(studentFamilyContactIds({ guardianContactId: " ", fatherContactId: null })).toEqual([]);
    expect(studentFamilyContactIds(null)).toEqual([]);
  });
});

describe("studentsShareFamily", () => {
  it("matches children who share only a mother", () => {
    expect(studentsShareFamily({ motherContactId: "m" }, { motherContactId: "m" })).toBe(true);
  });

  it("matches when one child's father is the other's guardian", () => {
    expect(studentsShareFamily({ fatherContactId: "p" }, { guardianContactId: "p" })).toBe(true);
  });

  it("does not treat a missing parent as a shared one", () => {
    expect(studentsShareFamily({ motherContactId: "a" }, { motherContactId: "b" })).toBe(false);
    expect(studentsShareFamily({ fatherName: " " }, { fatherName: "" })).toBe(false);
  });

  it("matches the same father name in another case", () => {
    expect(studentsShareFamily({ fatherName: "Karim Dad" }, { fatherName: "karim dad " })).toBe(
      true,
    );
  });
});
