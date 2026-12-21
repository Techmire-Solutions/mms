import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFindContacts = vi.fn();

vi.mock("../deps.js", () => ({
  findContactsMatchingUniqueValues: (...args: unknown[]) => mockFindContacts(...args),
  loadContactRuntimeDefaults: async () => ({ defaultPhoneCountryCode: "+92" }),
}));

import {
  describeStudentImportContactConflict,
  matchStudentImportContact,
  normalizeImportPersonName,
} from "../use-cases/studentImportContactMatch.js";

const zayd = {
  id: "c-1",
  name: "Zayd Ibn Ali",
  phones: [{ number: "+923001234567" }],
  emails: [{ address: "zayd@example.com" }],
};

describe("matchStudentImportContact", () => {
  beforeEach(() => {
    mockFindContacts.mockReset();
    mockFindContacts.mockResolvedValue([zayd]);
  });

  it("reuses the saved contact when the name matches too", async () => {
    await expect(
      matchStudentImportContact({ name: "  zayd   ibn ali ", phone: "+92 300 1234567" }),
    ).resolves.toEqual({ kind: "same", contactId: "c-1" });
  });

  it("refuses to link a different person who shares the phone (e.g. a sibling)", async () => {
    const match = await matchStudentImportContact({ name: "Ali ibn Husayn", phone: "03001234567" });
    expect(match).toEqual({
      kind: "other",
      contactId: "c-1",
      contactName: "Zayd Ibn Ali",
      matchedOn: "Phone Number",
    });
    if (match.kind !== "other") throw new Error("expected a conflict");
    expect(describeStudentImportContactConflict(match)).toContain(
      "Phone Number already belongs to Zayd Ibn Ali",
    );
  });

  it("looks the phone up as stored: local 03xx digits under the workspace country code", async () => {
    await matchStudentImportContact({ name: "Ali", phone: "0300-1234567" });
    expect(mockFindContacts).toHaveBeenCalledWith(
      expect.objectContaining({ phoneDigits: ["923001234567", "03001234567"] }),
    );
  });

  it("names the email when that is what matched", async () => {
    const match = await matchStudentImportContact({ name: "Other", email: "ZAYD@example.com" });
    expect(match).toMatchObject({ kind: "other", matchedOn: "Email Address" });
  });

  it("creates a new contact when nothing matches or no identity value is given", async () => {
    mockFindContacts.mockResolvedValueOnce([]);
    await expect(matchStudentImportContact({ name: "New", phone: "03119998888" })).resolves.toEqual(
      { kind: "none" },
    );
    await expect(matchStudentImportContact({ name: "New" })).resolves.toEqual({ kind: "none" });
    expect(mockFindContacts).toHaveBeenCalledTimes(1);
  });
});

describe("normalizeImportPersonName", () => {
  it("ignores case and spacing", () => {
    expect(normalizeImportPersonName(" Zayd  IBN ali ")).toBe("zayd ibn ali");
  });
});
