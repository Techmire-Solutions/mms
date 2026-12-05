import { describe, expect, it } from "vitest";
import { DEFAULT_COLUMN_REGISTRY } from "./contactTabRegistry.js";

describe("contacts default Work columns", () => {
  it("opens a new directory with the four essential lookup columns", () => {
    expect(
      DEFAULT_COLUMN_REGISTRY.filter((column) => column.enabled).map((column) => column.key),
    ).toEqual(["name", "phone", "whatsapp", "email"]);
  });

  it("keeps secondary identity and date columns available but opt-in", () => {
    const disabled = new Set(
      DEFAULT_COLUMN_REGISTRY.filter((column) => !column.enabled).map((column) => column.key),
    );
    for (const key of ["gender", "isSyed", "tag", "dob", "lunarDob", "city"]) {
      expect(disabled.has(key)).toBe(true);
    }
  });
});
