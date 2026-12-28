import { describe, expect, it } from "vitest";
import type { Contact, FieldDefinition } from "@mms/contracts";
import { computeContactRequiredProgress } from "./contactRequiredProgress";

const field = (key: string): FieldDefinition => ({
  key,
  label: key,
  type: "text",
  enabled: true,
  required: false,
  order: 0,
});

const progress = (
  contactDraft: Partial<Contact>,
  required: string[],
  requiredTabs: string[] = ["basic"],
  disabled: string[] = [],
) =>
  computeContactRequiredProgress({
    contactDraft,
    basicFields: ["firstName", "gender", "fatherName"].map(field),
    enabledTabIds: new Set(["basic", "phones"]),
    requiredTabIds: new Set(requiredTabs),
    isTabFieldEnabled: (_tab, key) => !disabled.includes(key),
    isTabFieldRequired: (_tab, key) => required.includes(key),
  });

describe("computeContactRequiredProgress", () => {
  it("always counts first name and ignores optional fields", () => {
    expect(progress({}, [])).toEqual({ filled: 0, total: 1, percent: 0 });
    expect(progress({ firstName: "Zayd" }, [])).toEqual({ filled: 1, total: 1, percent: 100 });
  });

  it("follows the fields the madrasa made required", () => {
    expect(progress({ firstName: "Zayd", gender: "Male" }, ["gender", "fatherName"])).toEqual({
      filled: 2,
      total: 3,
      percent: 67,
    });
  });

  it("does not count whitespace or disabled fields", () => {
    expect(progress({ firstName: "  " }, ["gender"], ["basic"], ["gender"])).toEqual({
      filled: 0,
      total: 1,
      percent: 0,
    });
  });

  it("needs a real entry for a required list and skips tabs that are switched off", () => {
    const blank = { firstName: "Zayd", phones: [{ number: " " }] } as Partial<Contact>;
    const real = { firstName: "Zayd", phones: [{ number: "3001234567" }] } as Partial<Contact>;

    expect(progress(blank, [], ["basic", "phones", "emails"])).toMatchObject({
      filled: 1,
      total: 2,
    });
    expect(progress(real, [], ["basic", "phones", "emails"])).toMatchObject({
      filled: 2,
      total: 2,
    });
  });

  it("reports nothing required when even first name is switched off", () => {
    expect(progress({}, [], ["basic"], ["firstName"])).toEqual({ filled: 0, total: 0, percent: 0 });
  });
});
