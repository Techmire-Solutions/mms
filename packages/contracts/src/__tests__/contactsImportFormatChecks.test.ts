import { describe, expect, it } from "vitest";
import { partitionContactsImportRecords } from "../schemas/contactsImport.dto.js";
import { contactImportFormatIssues } from "../schemas/contactsImportFormatChecks.js";

describe("contactImportFormatIssues", () => {
  it("rejects a birth date that is not a real day", () => {
    expect(contactImportFormatIssues({ dob: "2001-13-45" })).toEqual([
      'Date of Birth "2001-13-45" is not a real date (use YYYY-MM-DD)',
    ]);
  });

  it("rejects an email that is not an address, in either email shape", () => {
    expect(contactImportFormatIssues({ email: "not-an-email" })).toEqual([
      'Email Address "not-an-email" is not a valid email address',
    ]);
    expect(
      contactImportFormatIssues({ emails: [{ address: "ok@example.com" }, { address: "bad@" }] }),
    ).toEqual(['Email Address "bad@" is not a valid email address']);
  });

  it("accepts valid and empty values", () => {
    expect(
      contactImportFormatIssues({ dob: "1990-05-15", email: "", emails: [{ address: "a@b.co" }] }),
    ).toEqual([]);
  });
});

describe("partitionContactsImportRecords format checks", () => {
  it("fails the row with a readable reason instead of a database error later", () => {
    const result = partitionContactsImportRecords(
      [
        { name: "Omar", firstName: "Omar", dob: "2001-13-45" },
        { name: "Nadia", firstName: "Nadia", emails: [{ address: "not-an-email" }] },
        { name: "Valid", firstName: "Valid", dob: "1999-12-31" },
      ],
      { rowNumbers: [2, 3, 4] },
    );
    expect(result.errors).toEqual([
      { row: 2, reason: 'Omar: Date of Birth "2001-13-45" is not a real date (use YYYY-MM-DD)' },
      { row: 3, reason: 'Nadia: Email Address "not-an-email" is not a valid email address' },
    ]);
    expect(result.rowNumbers).toEqual([4]);
  });
});
