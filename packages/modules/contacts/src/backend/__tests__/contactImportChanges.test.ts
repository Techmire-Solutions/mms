import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import { diffContactImportFields } from "../use-cases/contactImportChanges.js";

const saved: Contact = {
  id: "c-1",
  name: "Syed Messum Abbas Hasni",
  firstName: "Syed Messum Abbas",
  lastName: "Hasni",
  gender: "male",
  dob: "2006-03-04",
  cnic: "42401 2048666 9",
  tags: ["Student", "Former Student"],
  phones: [
    { id: "p-1", label: "Mobile", countryCode: "+92", number: "3162098972", isPrimary: true },
  ],
  relationshipContacts: [
    { id: "r-1", contactId: "c-9", relationship: "Father" },
    { name: "Derived", contactId: "c-8", inferred: true },
  ],
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-20T00:00:00.000Z",
};

describe("diffContactImportFields", () => {
  it("given the same contact with different ids, order, case of gender and bookkeeping fields, should report no change", () => {
    // Arrange
    const next: Contact = {
      ...saved,
      gender: "Male",
      tags: ["former student", "student"],
      phones: [{ label: "Mobile", countryCode: "+92", number: "3162098972", isPrimary: true }],
      relationshipContacts: [{ contactId: "c-9", relationship: "Father" }],
      updatedAt: "2026-12-24T00:00:00.000Z",
      notes: "",
    };

    // Act + Assert
    expect(diffContactImportFields(saved, next)).toEqual([]);
  });

  it("given an edited phone, National ID, tag and relationship type, should name each changed field", () => {
    // Arrange
    const next: Contact = {
      ...saved,
      cnic: "",
      tags: ["Student"],
      phones: [{ label: "Mobile", countryCode: "+92", number: "3162965953", isPrimary: true }],
      relationshipContacts: [{ contactId: "c-9", relationship: "Uncle" }],
    };

    // Act + Assert
    expect(diffContactImportFields(saved, next)).toEqual([
      "CNIC / National ID",
      "Tag",
      "Phone Number",
      "Relationships",
    ]);
  });

  it("given a changed name, gender and birth date, should name them in column order", () => {
    // Arrange
    const next: Contact = {
      ...saved,
      firstName: "Syed Masoom",
      gender: "female",
      dob: "2006-04-03",
    };

    // Act + Assert
    expect(diffContactImportFields(saved, next)).toEqual(["First Name", "Gender", "Date of Birth"]);
  });

  it("given a saved system tag the write pipeline strips, should not report a Tag change", () => {
    // Arrange
    const withSystemTag: Contact = {
      ...saved,
      tags: ["Student"],
      tag: "Student",
      systemTags: [
        { name: "Student", source: "student", systemKey: "student:self", archived: false },
      ],
    };
    const next: Contact = { ...saved, tags: [], tag: "" };

    // Act + Assert
    expect(diffContactImportFields(withSystemTag, next)).toEqual([]);
  });

  it("given saved education and skills with stored sortOrder, should match the same items from the file", () => {
    // Arrange
    const stored: Contact = {
      ...saved,
      education: [
        {
          id: "edu-1",
          sortOrder: 0,
          institution: "City School",
          degree: "Matric / Secondary",
          year: "2022",
        },
      ],
      skills: [{ id: "skl-1", sortOrder: 0, name: "Calligraphy", isCertified: false }],
    };
    const next: Contact = {
      ...saved,
      education: [
        {
          institution: "City School",
          degree: "Matric / Secondary",
          year: "2022",
          isCurrentlyEnrolled: false,
        },
      ],
      skills: [{ name: "Calligraphy", isCertified: false }],
    };

    // Act + Assert
    expect(diffContactImportFields(stored, next)).toEqual([]);
  });
});
