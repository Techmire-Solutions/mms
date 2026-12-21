import { describe, expect, it } from "vitest";
import type { Contact } from "@mms/contracts";
import { foldContactScalarItems } from "../use-cases/contactScalarItems.js";

describe("foldContactScalarItems", () => {
  it("keeps a flat email and city from an import as stored items", () => {
    const folded = foldContactScalarItems({
      name: "Bilal Ahmed",
      firstName: "Bilal",
      email: " bilal@example.com ",
      city: "Lahore",
    } as Contact);
    expect(folded.emails).toEqual([
      { label: "Personal", address: "bilal@example.com", isPrimary: true },
    ]);
    expect(folded.addresses).toEqual([
      { label: "Home", line1: "", city: "Lahore", state: "", country: "", isPrimary: true },
    ]);
  });

  it("never overrides explicit arrays, even empty ones", () => {
    const folded = foldContactScalarItems({
      name: "A",
      firstName: "A",
      email: "a@example.com",
      emails: [],
      city: "Lahore",
      addresses: [{ label: "Work", line1: "x", city: "Karachi", isPrimary: true }],
    } as unknown as Contact);
    expect(folded.emails).toEqual([]);
    expect(folded.addresses).toHaveLength(1);
    expect(folded.addresses?.[0]).toMatchObject({ city: "Karachi" });
  });

  it("adds nothing when there are no flat values", () => {
    const folded = foldContactScalarItems({ name: "A", firstName: "A" } as Contact);
    expect(folded.emails).toBeUndefined();
    expect(folded.addresses).toBeUndefined();
  });
});
