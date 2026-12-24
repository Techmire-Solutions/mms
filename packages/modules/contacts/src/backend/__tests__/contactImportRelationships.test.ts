import { describe, expect, it } from "vitest";
import { keepSavedRelationshipLinks } from "../use-cases/contactImportRelationships.js";

describe("keepSavedRelationshipLinks", () => {
  it("given the linked id the export wrote in place of a name (title-cased), should keep the saved link", () => {
    // Arrange
    const saved = [
      { id: "r-1", contactId: "a1abbd5e-99d7-49f9-9210-2dc8421ce5e6", relationship: "Father" },
    ];

    // Act
    const result = keepSavedRelationshipLinks(saved, [
      { name: "A1abbd5e-99d7-49f9-9210-2dc8421ce5e6", relationship: "Father" },
    ]);

    // Assert
    expect(result).toEqual([
      { id: "r-1", contactId: "a1abbd5e-99d7-49f9-9210-2dc8421ce5e6", relationship: "Father" },
    ]);
  });

  it("given a named relationship, should keep its link and take the file's edited type and phone", () => {
    // Arrange
    const saved = [{ id: "r-1", name: "Amir Zaidi", contactId: "c-9", relationship: "Uncle" }];

    // Act
    const result = keepSavedRelationshipLinks(saved, [
      { name: "amir zaidi", relationship: "Father", phone: "3001234567" },
    ]);

    // Assert
    expect(result).toEqual([
      {
        id: "r-1",
        name: "amir zaidi",
        contactId: "c-9",
        relationship: "Father",
        phone: "3001234567",
      },
    ]);
  });

  it("given a new person or an inferred saved link, should leave the incoming item unlinked", () => {
    // Arrange
    const saved = [{ name: "Sara", contactId: "c-2", inferred: true }];

    // Act
    const result = keepSavedRelationshipLinks(saved, [{ name: "Sara" }, { name: "Bilal" }]);

    // Assert
    expect(result).toEqual([{ name: "Sara" }, { name: "Bilal" }]);
  });

  it("given two incoming items naming the same saved person, should link only the first", () => {
    // Arrange
    const saved = [{ name: "Ali", contactId: "c-1" }];

    // Act
    const result = keepSavedRelationshipLinks(saved, [{ name: "Ali" }, { name: "Ali" }]);

    // Assert
    expect(result).toEqual([{ name: "Ali", contactId: "c-1" }, { name: "Ali" }]);
  });
});
