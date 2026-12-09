import { describe, expect, it } from "vitest";
import { mergeContactEditSavePayload } from "./contactFormNormalize.js";
import type { Contact } from "./contactTypes.js";

describe("mergeContactEditSavePayload", () => {
  it("preserves bankDetails from the edit draft instead of dropping or wiping them", () => {
    const existing: Partial<Contact> = {
      id: "c-1",
      firstName: "Kausar",
      name: "Kausar Abbas Zaidi",
      bankDetails: [
        {
          id: "bd-1",
          bankName: "Meezan Bank",
          accountTitle: "Kausar Abbas",
          accountNumber: "PK36MEZN0001234567890123",
        },
      ],
    };

    const draft: Partial<Contact> = {
      id: "c-1",
      firstName: "Kausar",
      lastName: "Zaidi",
      bankDetails: [
        {
          id: "bd-1",
          bankName: "Meezan Bank",
          accountTitle: "Kausar Abbas Zaidi",
          accountNumber: "PK36MEZN0001234567890123",
        },
      ],
    };

    const payload = mergeContactEditSavePayload(existing, draft);

    expect(payload.bankDetails).toEqual([
      {
        id: "bd-1",
        bankName: "Meezan Bank",
        accountTitle: "Kausar Abbas Zaidi",
        accountNumber: "PK36MEZN0001234567890123",
      },
    ]);
  });

  it("allows intentionally clearing bankDetails when draft carries an empty array", () => {
    const existing: Partial<Contact> = {
      id: "c-1",
      firstName: "Kausar",
      name: "Kausar",
      bankDetails: [{ id: "bd-1", bankName: "HBL", accountTitle: "Kausar", accountNumber: "1234" }],
    };

    const payload = mergeContactEditSavePayload(existing, {
      id: "c-1",
      firstName: "Kausar",
      bankDetails: [],
    });

    expect(payload.bankDetails).toEqual([]);
  });

  it("falls back to existing bankDetails when draft omits bankDetails instead of leaving stale or undefined inconsistency", () => {
    const existing: Partial<Contact> = {
      id: "c-1",
      firstName: "Kausar",
      name: "Kausar Abbas Zaidi",
      bankDetails: [
        {
          id: "bd-1",
          bankName: "Meezan Bank",
          accountTitle: "Kausar Abbas",
          accountNumber: "PK36MEZN0001234567890123",
        },
      ],
    };

    const payload = mergeContactEditSavePayload(existing, {
      id: "c-1",
      firstName: "Kausar",
      lastName: "Zaidi",
    });

    expect(payload.bankDetails).toEqual(existing.bankDetails);
  });

  it("normalizes omitted bankDetails to [] when neither draft nor existing carries bankDetails (matching education/experience/skills)", () => {
    const payload = mergeContactEditSavePayload(
      { id: "c-1", firstName: "Kausar", name: "Kausar" },
      { id: "c-1", firstName: "Kausar" },
    );

    expect(payload.bankDetails).toEqual([]);
  });
});
