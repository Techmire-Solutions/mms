import { describe, expect, it } from "vitest";
import { studentsTransferSchema } from "../dataTransfer/schemas/studentsTransferSchema.js";
import { studentExportPhone } from "./studentExportPhone.js";
import { hydrateStudentFromContacts } from "./studentUtils.js";
import type { Student } from "./studentTypes.js";

describe("studentExportPhone", () => {
  it("writes the hydrated number with its dial code", () => {
    expect(studentExportPhone({ phone: "3001234567", phoneCountryCode: "+92" })).toBe(
      "+923001234567",
    );
    expect(studentExportPhone({ phone: "7911123456", phoneCountryCode: "+44" })).toBe(
      "+447911123456",
    );
  });

  it("keeps numbers that already carry a code, or have no code to add", () => {
    expect(studentExportPhone({ phone: "+923001234567", phoneCountryCode: "+92" })).toBe(
      "+923001234567",
    );
    expect(studentExportPhone({ phone: "3001234567" })).toBe("3001234567");
    expect(studentExportPhone({ phoneCountryCode: "+92" })).toBe("");
  });

  it("is the Phone Number cell of the Students export", () => {
    const contact = {
      id: "c-1",
      name: "Ali",
      phones: [{ number: "7911123456", countryCode: "+44", isPrimary: true }],
    };
    const student = hydrateStudentFromContacts({ id: "s-1", contactId: "c-1" } as Student, [
      contact,
    ]);
    expect(student.phoneCountryCode).toBe("+44");
    const grid = studentsTransferSchema.buildGrid(
      [student],
      [{ id: "phone", label: "Phone Number" }],
    );
    expect(grid[1]).toEqual(["+447911123456"]);
  });

  it("does not attach a dial code to a phone that did not come from the contact", () => {
    const student = hydrateStudentFromContacts(
      { id: "s-1", contactId: "c-1", phone: "3001234567" } as Student,
      [{ id: "c-1", name: "Ali" }],
    );
    expect(student.phoneCountryCode).toBeUndefined();
  });
});
