import { describe, expect, it } from "vitest";
import {
  STUDENT_GUARDIAN_RELATIONSHIP_LABEL,
  STUDENT_PARENT_RELATIONSHIP_LABEL,
  type Contact,
  type FieldDefinition,
  type ValidationError,
} from "@mms/contracts";
import { findStudentContactErrorTab, reconcileStudentContactErrors } from "./studentContactErrors";

const error = (fieldId: string): ValidationError => ({ fieldId, tabId: "basic", message: fieldId });
const fields = {
  basic: [
    { key: "contactRelationships", label: "R", type: "text", enabled: true, required: true },
    { key: "address", label: "A", type: "text", enabled: true, required: true },
  ],
} as unknown as Record<string, FieldDefinition[]>;
const contact = (patch: Partial<Contact>): Contact =>
  ({ id: "c1", name: "Adnan", firstName: "Adnan", lastName: "Aarain", ...patch }) as Contact;
const triad = [
  { contactId: "f", relationship: STUDENT_PARENT_RELATIONSHIP_LABEL, gender: "male" },
  { contactId: "m", relationship: STUDENT_PARENT_RELATIONSHIP_LABEL, gender: "female" },
  { contactId: "g", relationship: STUDENT_GUARDIAN_RELATIONSHIP_LABEL },
] as Contact["relationships"];

describe("findStudentContactErrorTab", () => {
  it("opens the contact tab that owns the first contact-level error", () => {
    expect(findStudentContactErrorTab([error("grNumber"), error("contactRelationships")])).toBe(
      "relationship",
    );
    expect(findStudentContactErrorTab([error("address")])).toBe("addresses");
  });

  it("returns null when no error belongs to the linked contact", () => {
    expect(findStudentContactErrorTab([error("grNumber"), error("contactId")])).toBeNull();
    expect(findStudentContactErrorTab([])).toBeNull();
  });
});

describe("reconcileStudentContactErrors", () => {
  const errors = [error("grNumber"), error("contactRelationships"), error("address")];

  it("drops only the gaps the saved contact closed", () => {
    const next = reconcileStudentContactErrors(
      errors,
      {},
      contact({ relationships: triad }),
      fields,
    );
    expect(next.map((e) => e.fieldId)).toEqual(["grNumber", "address"]);
  });

  it.each([
    ["one parent", triad?.slice(0, 1)],
    ["one guardian", triad?.slice(2)],
    [
      "two guardians",
      [
        { contactId: "g", relationship: STUDENT_GUARDIAN_RELATIONSHIP_LABEL },
        { contactId: "g2", relationship: STUDENT_GUARDIAN_RELATIONSHIP_LABEL },
      ] as Contact["relationships"],
    ],
  ])("closes the relationships error with %s", (_label, relationships) => {
    const next = reconcileStudentContactErrors(errors, {}, contact({ relationships }), fields);
    expect(next.map((e) => e.fieldId)).toEqual(["grNumber", "address"]);
  });

  it("keeps the relationships error while nobody is linked", () => {
    const next = reconcileStudentContactErrors(errors, {}, contact({ relationships: [] }), fields);
    expect(next.map((e) => e.fieldId)).toContain("contactRelationships");
  });

  it("drops gender and dob errors once the contact has them", () => {
    const pending = [error("gender"), error("dob")];
    expect(
      reconcileStudentContactErrors(
        pending,
        {},
        contact({ gender: "male", dob: "1991-05-05" }),
        {},
      ),
    ).toEqual([]);
    expect(reconcileStudentContactErrors(pending, {}, contact({}), {})).toHaveLength(2);
  });
});
