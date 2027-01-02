import { describe, expect, it } from "vitest";
import type { Contact, Student } from "@mms/contracts";
import { buildGuardianRecipients } from "./guardianRecipients";

const contact = (id: string, name: string, number?: string): Contact =>
  ({ id, name, phones: number ? [{ number, isPrimary: true }] : [] }) as unknown as Contact;
const student = (over: Record<string, unknown>): Student =>
  ({ id: "s1", contactId: "c1", name: "Child", phone: "+92300000", ...over }) as unknown as Student;

describe("buildGuardianRecipients", () => {
  it("messages the mother when she is the only linked person", () => {
    expect(
      buildGuardianRecipients([student({ motherContactId: "m" })], [contact("m", "Zahra", "+921")]),
    ).toMatchObject([{ id: "m", name: "Zahra", phone: "+921" }]);
  });

  it("prefers the guardian, and skips one without a number", () => {
    const child = student({ guardianContactId: "g", fatherContactId: "f" });
    const father = contact("f", "Karim", "+922");
    expect(buildGuardianRecipients([child], [contact("g", "Bilal", "+923"), father])[0]?.id).toBe(
      "g",
    );
    expect(buildGuardianRecipients([child], [contact("g", "Bilal"), father])[0]?.id).toBe("f");
  });

  it("falls back to the student's own contact", () => {
    expect(buildGuardianRecipients([student({ guardianContactId: "g" })], [])).toMatchObject([
      { id: "c1", phone: "+92300000" },
    ]);
  });

  it("sends siblings' family one message", () => {
    const kids = [student({ fatherContactId: "f" }), student({ id: "s2", fatherContactId: "f" })];
    expect(buildGuardianRecipients(kids, [contact("f", "Karim", "+922")])).toHaveLength(1);
  });
});
