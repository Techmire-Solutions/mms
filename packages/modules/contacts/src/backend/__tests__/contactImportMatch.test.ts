import { describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";
import {
  importNameKey,
  matchImportRowsToExistingContacts,
} from "../use-cases/contactImportMatch.js";

const existingAnam: Contact = {
  id: "c-anam",
  firstName: "Syeda Anam",
  lastName: "Zehra Rizvi",
  name: "Syeda Anam Zehra Rizvi",
  dob: "1990-03-14",
  phones: [{ number: "+923001112222", countryCode: "+92", isPrimary: true, label: "Mobile" }],
  emails: [],
};

function repoReturning(contacts: Contact[]) {
  return { findActiveContactsMatchingUniqueValues: vi.fn().mockResolvedValue(contacts) };
}

describe("matchImportRowsToExistingContacts", () => {
  it("given the same name and birth date but a new phone, should update the existing contact and keep both phones", async () => {
    // Arrange
    const repo = repoReturning([existingAnam]);
    const row: Contact = {
      id: "",
      name: "Syeda Anam Zehra Rizvi",
      firstName: "Syeda Anam",
      lastName: "Zehra Rizvi",
      dob: "1990-03-14",
      phones: [{ number: "+923339998888", countryCode: "+92", isPrimary: true, label: "Mobile" }],
    };

    // Act
    const [matched] = await matchImportRowsToExistingContacts("demo", [row], "+92", repo);

    // Assert
    expect(matched.id).toBe("c-anam");
    expect(matched.phones?.map((phone) => [phone.number, phone.isPrimary])).toEqual([
      ["+923001112222", true],
      ["+923339998888", false],
    ]);
    expect(repo.findActiveContactsMatchingUniqueValues).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining({ scalars: [{ fieldKey: "dob", normalized: "1990-03-14" }] }),
      [],
    );
  });

  it("given the same name but a different birth date, should keep the row as a new contact", async () => {
    // Arrange
    const repo = repoReturning([{ ...existingAnam, dob: "1990-03-14" }]);
    const row: Contact = {
      id: "",
      name: "Syeda Anam Zehra Rizvi",
      firstName: "Syeda Anam",
      lastName: "Zehra Rizvi",
      dob: "1992-07-01",
    };

    // Act
    const [matched] = await matchImportRowsToExistingContacts("demo", [row], "+92", repo);

    // Assert
    expect(matched.id).toBe("");
  });

  it("given two existing contacts with the same name and birth date, should not guess", async () => {
    // Arrange
    const repo = repoReturning([existingAnam, { ...existingAnam, id: "c-anam-2" }]);
    const row: Contact = {
      id: "",
      name: "Syeda Anam Zehra Rizvi",
      firstName: "Syeda Anam",
      lastName: "Zehra Rizvi",
      dob: "1990-03-14",
    };

    // Act
    const [matched] = await matchImportRowsToExistingContacts("demo", [row], "+92", repo);

    // Assert
    expect(matched.id).toBe("");
  });

  it("given a shared phone, should match on it and leave the row's phones as sent", async () => {
    // Arrange
    const repo = repoReturning([existingAnam]);
    const row: Contact = {
      id: "",
      name: "Syeda Anam Zehra Rizvi",
      firstName: "Syeda Anam",
      lastName: "Zehra Rizvi",
      phones: [{ number: "+923001112222", countryCode: "+92", isPrimary: true, label: "Mobile" }],
    };

    // Act
    const [matched] = await matchImportRowsToExistingContacts("demo", [row], "+92", repo);

    // Assert
    expect(matched).toEqual({ ...row, id: "c-anam" });
  });

  it("given a row without phone, email or a valid birth date, should skip the lookup", async () => {
    // Arrange
    const repo = repoReturning([existingAnam]);
    const row: Contact = { id: "", name: "Syeda Anam", firstName: "Syeda Anam", dob: "14/03/1990" };

    // Act
    const [matched] = await matchImportRowsToExistingContacts("demo", [row], "+92", repo);

    // Assert
    expect(matched).toEqual(row);
    expect(repo.findActiveContactsMatchingUniqueValues).not.toHaveBeenCalled();
  });
});

describe("importNameKey", () => {
  it("given a surname typed into both name boxes, should key the same as the plain name", () => {
    // Arrange
    const doubled: Contact = {
      id: "c-1",
      name: "Asra Jawed Jawed",
      firstName: "Asra Jawed",
      lastName: "Jawed",
    };
    const plain: Contact = { id: "c-2", name: "Asra Jawed", firstName: "Asra Jawed" };

    // Act
    const keys = [importNameKey(doubled), importNameKey(plain)];

    // Assert
    expect(keys).toEqual(["asra jawed", "asra jawed"]);
  });
});
