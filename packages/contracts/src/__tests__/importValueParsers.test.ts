import { describe, expect, it } from "vitest";
import {
  importChoiceSchema,
  importDateSchema,
  importEmailSchema,
  importPercentSchema,
  parseImportChoice,
  parseImportDate,
  parseImportPercent,
} from "../dataTransfer/core/importValueParsers.js";

describe("importValueParsers", () => {
  it.each([
    ["2012-05-14", "2012-05-14"],
    ["2012/5/4", "2012-05-04"],
    ["2012-05-14T00:00:00.000Z", "2012-05-14"],
    ["14/05/2012", "2012-05-14"],
    ["4-5-2012", "2012-05-04"],
    ["14.05.2012", "2012-05-14"],
  ])("normalizes the date %s to %s", (raw, expected) => {
    expect(parseImportDate(raw)).toBe(expected);
    expect(importDateSchema.safeParse(parseImportDate(raw)).success).toBe(true);
  });

  it("rejects impossible or free-text dates with the accepted format in the message", () => {
    for (const raw of ["31/02/2012", "May 2012", "2012-13-01"]) {
      const result = importDateSchema.safeParse(parseImportDate(raw));
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toContain("YYYY-MM-DD");
    }
  });

  it("matches choices case-insensitively and lists the allowed values", () => {
    const gender = importChoiceSchema(["male", "female"]);
    expect(gender.safeParse(parseImportChoice(" MALE ")).success).toBe(true);
    const bad = gender.safeParse(parseImportChoice("m"));
    expect(bad.error?.issues[0]?.message).toBe("Must be one of: male, female");
  });

  it("validates emails", () => {
    expect(importEmailSchema.safeParse("ali@example.com").success).toBe(true);
    expect(importEmailSchema.safeParse("ali@example").success).toBe(false);
  });

  it("parses percentages with or without % and bounds them to 0–100", () => {
    expect(parseImportPercent("10%")).toBe(10);
    expect(importPercentSchema.safeParse(parseImportPercent("12.5")).success).toBe(true);
    expect(importPercentSchema.safeParse(parseImportPercent("120")).success).toBe(false);
    expect(importPercentSchema.safeParse(parseImportPercent("ten")).success).toBe(false);
  });
});
