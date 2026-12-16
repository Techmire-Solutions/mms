import { describe, expect, it } from "vitest";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { formatClassAdmissionSummary } from "./classAdmissionSummary";
import { EMPTY_CLASS } from "./classDetailDraftDefaults";

const t = ((key: string, vars?: Record<string, unknown>) => {
  if (key === "sessions.classes.form.admissionAgeRange") return `Ages ${vars?.min}–${vars?.max}`;
  if (key === "sessions.classes.form.admissionAgeMin") return `Age ${vars?.min}+`;
  if (key === "sessions.classes.form.admissionAgeMax") return `Up to age ${vars?.max}`;
  if (key === "sessions.classes.form.admissionMaxStudents") return `Max ${vars?.count}`;
  if (key === "sessions.classes.form.admissionDeadlinesSet") return "Deadlines set";
  return key;
}) as unknown as TranslationFunction;

describe("formatClassAdmissionSummary", () => {
  it("returns admissionRulesNone when no age, capacity, or deadline is set", () => {
    expect(formatClassAdmissionSummary(EMPTY_CLASS, t)).toBe(
      "sessions.classes.form.admissionRulesNone",
    );
  });

  it("formats age range + max students", () => {
    expect(
      formatClassAdmissionSummary({ ...EMPTY_CLASS, minAge: 8, maxAge: 12, maxStudents: 25 }, t),
    ).toBe("Ages 8–12 · Max 25");
  });

  it("formats min-only and max-only ages", () => {
    expect(formatClassAdmissionSummary({ ...EMPTY_CLASS, minAge: 8 }, t)).toBe("Age 8+");
    expect(formatClassAdmissionSummary({ ...EMPTY_CLASS, maxAge: 12 }, t)).toBe("Up to age 12");
  });

  it("formats deadline-only rules", () => {
    expect(
      formatClassAdmissionSummary({ ...EMPTY_CLASS, enrollmentDeadline: "2026-08-31" }, t),
    ).toBe("Deadlines set");
  });
});
