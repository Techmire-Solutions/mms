import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import { typedPhoneForDigits } from "../use-cases/contactPhoneDisplay.js";

const typed = (...numbers: string[]) =>
  ({ phones: numbers.map((number) => ({ number })) }) as Partial<Contact>;

describe("typedPhoneForDigits", () => {
  it("returns the typed number whose digits match the stored key", () => {
    expect(typedPhoneForDigits("923001234567", typed("+92 300 1234567"))).toBe("+92 300 1234567");
    expect(typedPhoneForDigits("923001234567", typed("0300-1234567"))).toBe("0300-1234567");
    expect(typedPhoneForDigits("923001234567", typed("3001234567"))).toBe("3001234567");
  });

  it("picks the matching phone among several, including the scalar phone", () => {
    const input = { ...typed("0311 2223333"), phone: "0300 1234567" } as Partial<Contact>;
    expect(typedPhoneForDigits("923001234567", input)).toBe("0300 1234567");
  });

  it("falls back when nothing typed matches or no input is given", () => {
    expect(typedPhoneForDigits("923001234567", typed("0311 2223333"))).toBe("923001234567");
    expect(typedPhoneForDigits("923001234567", undefined, "+923001234567")).toBe("+923001234567");
    // Short fragments never match by suffix.
    expect(typedPhoneForDigits("923001234567", typed("4567"))).toBe("923001234567");
  });
});
