import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import { computeAccountProfileCompleteness } from "./accountProfileCompleteness";

const baseContact = {
  id: 1,
  name: "Ayesha Rahman",
  firstName: "Ayesha",
} as unknown as Contact;

describe("computeAccountProfileCompleteness", () => {
  it("returns 0 when there is no contact", () => {
    expect(computeAccountProfileCompleteness(null)).toBe(0);
  });

  it("does not report 0% for a contact with a name and email", () => {
    const score = computeAccountProfileCompleteness({
      ...baseContact,
      emails: [{ address: "ayesha@example.com" }],
    } as Contact);

    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it("reaches 100 for a fully populated core identity", () => {
    const score = computeAccountProfileCompleteness({
      ...baseContact,
      emails: [{ address: "ayesha@example.com" }],
      phones: [{ number: "+923001234567" }],
      avatar: "https://example.com/a.png",
      gender: "female",
      dob: "1995-01-01",
      line1: "12 Garden Road",
    } as unknown as Contact);

    expect(score).toBe(100);
  });
});
