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

  it("given a CNIC held by one of two same-name contacts, should update the one that holds it", async () => {
    // Arrange: an earlier import left a bare copy (same name and birth date, no CNIC) next to the
    // full record, so name + birth date alone is ambiguous and the row used to fail on the CNIC.
    const full: Contact = { ...existingAnam, id: "c-anam", cnic: "42201 4620428 1", phones: [] };
    const bareCopy: Contact = { ...existingAnam, id: "c-anam-copy", phones: [] };
    const repo = repoReturning([bareCopy, full]);
    const row: Contact = {
      id: "",
      name: "Syeda Anam Zehra Rizvi",
      firstName: "Syeda Anam",
      lastName: "Zehra Rizvi",
      dob: "1990-03-14",
      cnic: "4220146204281",
    };

    // Act
    const [matched] = await matchImportRowsToExistingContacts("demo", [row], "+92", repo);

    // Assert
    expect(matched).toEqual({ ...row, id: "c-anam" });
    expect(repo.findActiveContactsMatchingUniqueValues).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining({
        scalars: expect.arrayContaining([{ fieldKey: "cnic", normalized: "4220146204281" }]),
      }),
      [],
    );
  });

  it("given a CNIC held by a contact with a different name, should not overwrite that person", async () => {
    // Arrange
    const repo = repoReturning([{ ...existingAnam, cnic: "42201-4620428-1" }]);
    const row: Contact = {
      id: "",
      name: "Hassan Raza",
      firstName: "Hassan",
      lastName: "Raza",
      cnic: "42201-4620428-1",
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

  it("given a row without phone, email or a valid birth date, should match a unique same-name contact", async () => {
    // Arrange
    const repo = repoReturning([existingAnam]);
    const row: Contact = { id: "", name: "Syeda Anam", firstName: "Syeda Anam", dob: "14/03/1990" };

    // Act
    const [matched] = await matchImportRowsToExistingContacts("demo", [row], "+92", repo);

    // Assert
    expect(matched).toEqual(row);
    expect(repo.findActiveContactsMatchingUniqueValues).toHaveBeenCalledWith(
      "demo",
      {
        phoneDigits: [],
        emails: [],
        scalars: [],
        names: ["syeda anam"],
      },
      [],
    );
  });
});

describe("importNameKey", () => {
  it("given an export of a full record and its bare copy, should match each row to its own record", async () => {
    // Arrange: the workspace holds a full record and a bare same-name copy; the export carries
    // both, and re-importing it showed the bare row as "new" because name + birth date matched two.
    const full: Contact = {
      ...existingAnam,
      id: "c-full",
      cnic: "42101 7351717 4",
      phones: [],
      emails: [{ address: "anam@example.com", isPrimary: true, label: "Personal" }],
    };
    const bare: Contact = { ...existingAnam, id: "c-bare", phones: [], emails: [] };
    const repo = repoReturning([full, bare]);
    const base = {
      id: "",
      name: "Syeda Anam Zehra Rizvi",
      firstName: "Syeda Anam",
      lastName: "Zehra Rizvi",
      dob: "1990-03-14",
    };
    const fullRow: Contact = { ...base, cnic: "42101 7351717 4", email: "anam@example.com" };
    const bareRow: Contact = { ...base };

    // Act: the bare row comes first, so order alone cannot settle it.
    const matched = await matchImportRowsToExistingContacts(
      "demo",
      [bareRow, fullRow],
      "+92",
      repo,
    );

    // Assert
    expect(matched.map((row) => row.id)).toEqual(["c-bare", "c-full"]);
  });

  it("given a name-only bare copy next to a record with a CNIC, should match the bare row once the CNIC row claims the full record", async () => {
    // Arrange
    const full: Contact = {
      ...existingAnam,
      id: "c-full",
      dob: "",
      cnic: "4240161444327",
      phones: [],
    };
    const bare: Contact = { ...existingAnam, id: "c-bare", dob: "", phones: [] };
    const repo = repoReturning([bare, full]);
    const base = { id: "", name: "Syeda Anam Zehra Rizvi", firstName: "Syeda Anam" };

    // Act
    const matched = await matchImportRowsToExistingContacts(
      "demo",
      [
        { ...base, cnic: "42401 6144432 7" },
        { ...base, lastName: "Zehra Rizvi" },
      ],
      "+92",
      repo,
    );

    // Assert
    expect(matched.map((row) => row.id)).toEqual(["c-full", "c-bare"]);
  });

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
