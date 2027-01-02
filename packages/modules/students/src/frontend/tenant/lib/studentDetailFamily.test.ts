import { describe, expect, it } from "vitest";
import type { Contact, Student } from "@mms/contracts";
import { buildStudentRelationships, collectUnloadedSiblingIds } from "./studentDetailRelationships";
import { buildStudentSiblings } from "./studentDetailSiblingMatch";

const maryam = {
  id: "c1",
  name: "Maryam",
  relationshipContacts: [{ contactId: "mum", name: "Zahra", relationship: "Parent" }],
} as unknown as Contact;
const mum = {
  id: "mum",
  name: "Zahra",
  relationshipContacts: [
    { contactId: "c1", relationship: "Child", inferred: true },
    { contactId: "c2", relationship: "Child", inferred: true },
  ],
} as unknown as Contact;
const musa = { id: "c2", name: "Musa" } as unknown as Contact;
const student = { id: "s1", contactId: "c1", name: "Maryam" } as unknown as Student;

const names = (contactList: Contact[]) =>
  buildStudentRelationships({
    student,
    studentContact: maryam,
    contactList,
    guardians: {},
    t: ((key: string) => key) as never,
    emptyDash: "-",
  }).map((row) => row.name);

describe("family of a student linked to the mother only", () => {
  it("finds the sibling student through the mother", () => {
    const sibling = { id: "s2", name: "Musa", motherContactId: "mum" } as unknown as Student;
    const stranger = { id: "s3", name: "Omar", motherContactId: "other" } as unknown as Student;
    expect(
      buildStudentSiblings(student, { motherContactId: "mum" }, [sibling, stranger], []).map(
        (row) => row.id,
      ),
    ).toEqual(["s2"]);
  });

  it("asks for the sibling's contact, then shows their name", () => {
    expect(collectUnloadedSiblingIds(maryam, [maryam, mum])).toEqual(["c2"]);
    expect(names([maryam, mum])).toEqual(["Zahra"]);
    expect(names([maryam, mum, musa])).toEqual(["Zahra", "Musa"]);
  });
});
