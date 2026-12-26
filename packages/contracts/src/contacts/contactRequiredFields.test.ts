import { describe, expect, it } from "vitest";
import { buildDynamicContactSchema } from "./contactDynamicValidation.js";
import { resolveContactEnabledTabIds } from "./contactEnabledTabs.js";
import {
  buildContactRequiredFieldsBase,
  listContactRequirableFields,
  setContactFieldRequired,
  withoutContactRequiredFields,
} from "./contactRequiredFields.js";
import type { FieldConfig } from "./contactTypes.js";

const requiredIds = (config: FieldConfig): string[] =>
  listContactRequirableFields(config)
    .filter((row) => row.required)
    .map((row) => row.id);

const issuesFor = (config: FieldConfig, contact: Record<string, unknown>): string[] => {
  const parsed = buildDynamicContactSchema(
    config,
    resolveContactEnabledTabIds(config, ""),
    new Set(config.requiredTabs),
    config.fields,
  ).safeParse(contact);
  return parsed.success ? [] : parsed.error.issues.map((issue) => String(issue.path[0]));
};

describe("contact required fields", () => {
  it("lists the fields a workspace can require, with today's defaults when nothing is saved", () => {
    const base = buildContactRequiredFieldsBase(null);
    expect(listContactRequirableFields(base).map((row) => row.id)).toEqual([
      "basic:firstName",
      "basic:lastName",
      "basic:fatherName",
      "basic:gender",
      "basic:dob",
      "basic:cnic",
      "phones",
      "emails",
      "addresses",
    ]);
    expect(requiredIds(base)).toEqual(["basic:firstName", "basic:gender"]);
    expect(listContactRequirableFields(base)[0]?.locked).toBe(true);
  });

  it("requires CNIC and date of birth once they are switched on", () => {
    let config = buildContactRequiredFieldsBase(null);
    config = setContactFieldRequired(config, "basic:cnic", true);
    config = setContactFieldRequired(config, "basic:dob", true);
    expect(issuesFor(config, { firstName: "Ali", gender: "Male" })).toEqual(["dob", "cnic"]);
    expect(
      issuesFor(config, {
        firstName: "Ali",
        gender: "Male",
        dob: "2001-02-03",
        cnic: "35202-1234567-1",
      }),
    ).toEqual([]);
  });

  it("requires at least one phone through requiredTabs and can switch it off again", () => {
    const on = setContactFieldRequired(buildContactRequiredFieldsBase(null), "phones", true);
    expect(on.requiredTabs).toEqual(["phones"]);
    expect(issuesFor(on, { firstName: "Ali", gender: "Male" })).toEqual(["phones"]);
    expect(setContactFieldRequired(on, "phones", true).requiredTabs).toEqual(["phones"]);
    expect(setContactFieldRequired(on, "phones", false).requiredTabs).toEqual([]);
  });

  it("never un-requires first name and ignores fields it does not offer", () => {
    const base = buildContactRequiredFieldsBase(null);
    expect(setContactFieldRequired(base, "basic:firstName", false)).toEqual(base);
    expect(setContactFieldRequired(base, "basic:isSyed", true)).toEqual(base);
  });

  it("does not offer a field or tab the workspace has turned off", () => {
    const base = buildContactRequiredFieldsBase(null);
    const config: FieldConfig = {
      ...base,
      fields: {
        ...base.fields,
        basic: (base.fields.basic ?? []).map((field) =>
          field.key === "cnic" ? { ...field, enabled: false } : field,
        ),
      },
      formTabs: [
        { key: "basic", label: "Basic", enabled: true, order: 0 },
        { key: "phones", label: "Phones", enabled: true, order: 1 },
        { key: "emails", label: "Emails", enabled: false, order: 2 },
      ],
    };
    const ids = listContactRequirableFields(config).map((row) => row.id);
    expect(ids).not.toContain("basic:cnic");
    expect(ids).not.toContain("emails");
    expect(ids).toContain("phones");
  });

  it("keeps the saved version and fields, and does not mutate its input", () => {
    const saved = { ...buildContactRequiredFieldsBase(null), version: 7 };
    const before = JSON.stringify(saved);
    const next = setContactFieldRequired(buildContactRequiredFieldsBase(saved), "basic:cnic", true);
    expect(next.version).toBe(7);
    expect(JSON.stringify(saved)).toBe(before);
  });

  it("can relax everything except first name for records the system creates", () => {
    let config = setContactFieldRequired(buildContactRequiredFieldsBase(null), "basic:cnic", true);
    config = setContactFieldRequired(config, "phones", true);
    const relaxed = withoutContactRequiredFields(config);
    expect(requiredIds(relaxed)).toEqual(["basic:firstName"]);
    expect(issuesFor(relaxed, { firstName: "Guardian" })).toEqual([]);
    expect(issuesFor(relaxed, {})).toEqual(["firstName"]);
  });
});
