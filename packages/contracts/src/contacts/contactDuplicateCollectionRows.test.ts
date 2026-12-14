import { describe, expect, it } from "vitest";
import type { Contact } from "./contactTypes.js";
import { findDuplicateContactCollectionRows } from "./contactDuplicateCollectionRows.js";

describe("findDuplicateContactCollectionRows", () => {
  it("given the same social URL twice, should flag the second row", () => {
    // Arrange
    const contact: Partial<Contact> = {
      socials: [
        { platform: "Facebook", url: "https://www.facebook.com/duquran" },
        { platform: "facebook", url: "facebook.com/duquran/" },
      ],
    };

    // Act
    const duplicates = findDuplicateContactCollectionRows(contact);

    // Assert
    expect(duplicates).toEqual([
      { tabId: "socials", index: 1, fieldId: "url", itemKey: "contacts.validation.itemSocial" },
    ]);
  });

  it("given identical experience rows, should flag the repeat but not a different role", () => {
    // Arrange
    const row = {
      title: "Admin Supervisor",
      organization: "AT",
      location: "Ancholi Karachi",
      startDate: "2026-12-11",
      isCurrent: true,
    };
    const contact: Partial<Contact> = {
      experience: [row, { ...row, title: "Teacher" }, { ...row, title: " admin  supervisor " }],
    };

    // Act
    const duplicates = findDuplicateContactCollectionRows(contact);

    // Assert
    expect(duplicates.map((d) => [d.tabId, d.index])).toEqual([["experience", 2]]);
  });

  it("given the same number with and without the trunk zero, should flag the phone", () => {
    // Arrange
    const contact: Partial<Contact> = {
      phones: [
        { label: "Mobile", countryCode: "+92", number: "3442241024" },
        { label: "Home", countryCode: "+92", number: "03442241024" },
        { label: "Mobile", countryCode: "+91", number: "3442241024" },
      ],
    };

    // Act
    const duplicates = findDuplicateContactCollectionRows(contact);

    // Assert
    expect(duplicates.map((d) => d.index)).toEqual([1]);
  });

  it("given blank rows, should not report them", () => {
    // Arrange
    const contact: Partial<Contact> = {
      socials: [
        { platform: "", url: "" },
        { platform: "", url: "" },
      ],
      skills: [{ name: "" }, { name: "" }],
    };

    // Act
    const duplicates = findDuplicateContactCollectionRows(contact);

    // Assert
    expect(duplicates).toEqual([]);
  });
});
