import { describe, expect, it } from "vitest";
import type { Contact, FieldDefinition } from "./contactTypes.js";
import { withSavedContactOptions } from "./contactSavedOptionValues.js";

const select = (key: string, options: string[]): FieldDefinition => ({
  key,
  label: key,
  type: "select",
  enabled: true,
  required: false,
  order: 0,
  options,
});

const fields = {
  basic: [select("gender", ["male", "female"])],
  addresses: [select("label", ["Home", "Work"])],
  socials: [select("platform", ["Facebook"])],
};

const saved = {
  firstName: "Ali",
  gender: "Male",
  addresses: [{ label: "Office" }, { label: "home" }],
  socials: [{ platform: "X" }, { platform: "X" }],
} as unknown as Contact;

describe("withSavedContactOptions", () => {
  it("adds values the saved contact holds that Setup does not list, once each", () => {
    const next = withSavedContactOptions(fields, [saved]);
    expect(next.addresses?.[0]?.options).toEqual(["Home", "Work", "Office"]);
    expect(next.socials?.[0]?.options).toEqual(["Facebook", "X"]);
  });

  it("leaves lists alone when every saved value is already listed", () => {
    expect(withSavedContactOptions(fields, [saved]).basic?.[0]).toBe(fields.basic[0]);
  });

  it("changes nothing for a new contact, and never the shared configuration", () => {
    expect(withSavedContactOptions(fields, [undefined])).toEqual(fields);
    withSavedContactOptions(fields, [saved]);
    expect(fields.addresses[0]?.options).toEqual(["Home", "Work"]);
  });
});
