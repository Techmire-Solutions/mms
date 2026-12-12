import { describe, expect, it } from "vitest";
import { planContactPhoneCleanup } from "../contacts/contactPhoneCleanup.js";

describe("planContactPhoneCleanup", () => {
  it("keeps one row per number and deletes the doubled / cross-prefix copies", () => {
    const plan = planContactPhoneCleanup(
      [
        { id: "ph-1", label: "Main", number: "3333934543", countryCode: "+91", isPrimary: true },
        {
          id: "ph-2",
          label: "Main",
          number: "3333934543",
          countryCode: "+92",
          isPrimary: false,
          whatsappStatus: "REGISTERED",
        },
        { id: "ph-3", label: "Main", number: "33339345433333934543", countryCode: "+92" },
      ],
      "+92",
    );

    expect([...plan.deleteIds].sort()).toEqual(["ph-1", "ph-3"]);
    expect(plan.updates).toEqual([
      {
        id: "ph-2",
        number: "3333934543",
        countryCode: "+92",
        isPrimary: true,
        whatsappStatus: "REGISTERED",
      },
    ]);
  });

  it("returns an empty plan when the phones are already distinct", () => {
    const plan = planContactPhoneCleanup(
      [
        { id: "a", label: "Main", number: "3001234567", countryCode: "+92", isPrimary: true },
        { id: "b", label: "Work", number: "3217654321", countryCode: "+92", isPrimary: false },
      ],
      "+92",
    );
    expect(plan).toEqual({ deleteIds: [], updates: [] });
  });

  it("only updates a kept row when a stored field actually changes", () => {
    const plan = planContactPhoneCleanup(
      [
        { id: "a", label: "Main", number: "3001234567", countryCode: "+92", isPrimary: false },
        { id: "b", label: "Main", number: "+91 3001234567", countryCode: "+91", isPrimary: true },
      ],
      "+92",
    );
    expect(plan.deleteIds).toEqual(["b"]);
    expect(plan.updates).toEqual([
      { id: "a", number: "3001234567", countryCode: "+92", isPrimary: true, whatsappStatus: null },
    ]);
  });
});
