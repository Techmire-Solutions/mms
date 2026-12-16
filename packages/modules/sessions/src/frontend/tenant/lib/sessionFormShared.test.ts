import { describe, expect, it } from "vitest";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import {
  addMonthsIso,
  buildSessionDraftFromRecord,
  formatSessionCompletionSummary,
  formatSessionFeeSummary,
  formatSessionProgramSummary,
  formatSessionWorkingDaysSummary,
  normalizeDefaultDuration,
  resolveSessionLockMessage,
  sessionFieldElementId,
  sessionFieldSectionId,
} from "./sessionFormShared";

const t = ((key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key) as TranslationFunction;

describe("addMonthsIso", () => {
  it("adds whole months and rolls into the next year", () => {
    expect(addMonthsIso("2026-01-15", 12)).toBe("2027-01-15");
    expect(addMonthsIso("2026-12-01", 1)).toBe("2027-01-01");
  });

  it("clamps to the last day of the target month", () => {
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsIso("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsIso("2026-03-31", 1)).toBe("2026-04-30");
  });

  it("supports zero and negative month deltas", () => {
    expect(addMonthsIso("2026-06-15", 0)).toBe("2026-06-15");
    expect(addMonthsIso("2026-01-15", -1)).toBe("2025-12-15");
  });

  it("returns an empty string for malformed or impossible dates", () => {
    expect(addMonthsIso("", 12)).toBe("");
    expect(addMonthsIso("2026-2-1", 12)).toBe("");
    expect(addMonthsIso("2026-02-31", 1)).toBe("");
    expect(addMonthsIso("2026-13-01", 1)).toBe("");
    expect(addMonthsIso("2026-01-01", 1.5)).toBe("");
  });
});

describe("normalizeDefaultDuration", () => {
  it("accepts a valid month count and clamps invalid values to 12", () => {
    expect(normalizeDefaultDuration("6")).toBe(6);
    expect(normalizeDefaultDuration(18)).toBe(18);
    expect(normalizeDefaultDuration("0")).toBe(12);
    expect(normalizeDefaultDuration("999")).toBe(12);
    expect(normalizeDefaultDuration("")).toBe(12);
    expect(normalizeDefaultDuration(undefined)).toBe(12);
  });
});

describe("session field maps", () => {
  it("routes fields to the disclosure section that renders them", () => {
    expect(sessionFieldSectionId("name")).toBe("basics");
    expect(sessionFieldSectionId("endDate")).toBe("basics");
    expect(sessionFieldSectionId("baseFee")).toBe("fee");
    expect(sessionFieldSectionId("workingDays")).toBe("days");
    expect(sessionFieldSectionId("minAttendancePct")).toBe("completion");
    expect(sessionFieldSectionId("programId")).toBe("program");
    expect(sessionFieldSectionId("unknownField")).toBe("basics");
  });

  it("maps every editable field to its DOM id", () => {
    expect(sessionFieldElementId("categoryId")).toBe("session-category");
    expect(sessionFieldElementId("programId")).toBe("session-program");
    expect(sessionFieldElementId("requiresExamPass")).toBe("session-requiresExamPass");
    expect(sessionFieldElementId("workingDays")).toBeUndefined();
  });
});

describe("session section summary formatters", () => {
  it("formats fee summary when blank/zero vs positive", () => {
    expect(formatSessionFeeSummary("", "PKR", t)).toBe("sessions.form.summaryNoFee");
    expect(formatSessionFeeSummary("0", "PKR", t)).toBe("sessions.form.summaryNoFee");
    expect(formatSessionFeeSummary("2000", "PKR", t)).toBe(
      'sessions.form.perMonth:{"amount":"PKR 2000"}',
    );
  });

  it("formats working days summary when empty vs selected", () => {
    expect(formatSessionWorkingDaysSummary([], "en", t)).toBe(
      "sessions.form.summaryWorkingDaysDefault",
    );
    expect(formatSessionWorkingDaysSummary(["saturday", "sunday"], "en", t)).toBe("Sun, Sat");
  });

  it("formats completion criteria summary", () => {
    expect(formatSessionCompletionSummary("", false, t)).toBe("sessions.form.summaryNone");
    expect(formatSessionCompletionSummary("75", false, t)).toBe(
      'sessions.form.summaryAttendancePct:{"pct":"75"}',
    );
    expect(formatSessionCompletionSummary("", true, t)).toBe(
      "sessions.completion.requiresExamPass",
    );
    expect(formatSessionCompletionSummary("75", true, t)).toBe(
      'sessions.form.summaryAttendancePct:{"pct":"75"} · sessions.completion.requiresExamPass',
    );
  });

  it("formats program and notes summary", () => {
    expect(formatSessionProgramSummary("", "", t)).toBe("sessions.form.summaryNone");
    expect(formatSessionProgramSummary("Hifz Track", "", t)).toBe("Hifz Track");
    expect(formatSessionProgramSummary("", "Short summer course", t)).toBe(
      "sessions.form.summaryNotesAdded",
    );
    expect(formatSessionProgramSummary("Hifz Track", "Short", t)).toBe(
      "Hifz Track · sessions.form.summaryNotesAdded",
    );
  });
});

describe("resolveSessionLockMessage", () => {
  it("renders localized field labels for known violation codes", () => {
    const message = "This session has started; locked changes: startDate, category, criteria";
    expect(resolveSessionLockMessage(message, t)).toBe(
      'sessions.lock.blocked:{"fields":"sessions.lock.field.startDate, sessions.lock.field.category, sessions.lock.field.criteria"}',
    );
  });

  it("falls through for unrelated messages or unknown codes", () => {
    expect(resolveSessionLockMessage("This session overlaps another", t)).toBeNull();
    expect(
      resolveSessionLockMessage("This session has started; locked changes: mysteryField", t),
    ).toBeNull();
  });
});

describe("buildSessionDraftFromRecord", () => {
  const options = {
    defaultCurrency: "USD",
    today: "2026-01-01",
    defaultDurationMonths: 12,
  };

  it("seeds a new session with the workspace day and suggested end date", () => {
    const draft = buildSessionDraftFromRecord(null, options);
    expect(draft.startDate).toBe("2026-01-01");
    expect(draft.endDate).toBe("2027-01-01");
    expect(draft.status).toBe("draft");
    expect(draft.currency).toBe("USD");
  });

  it("keeps stored dates for edit and copy (no auto-derived end date)", () => {
    const draft = buildSessionDraftFromRecord(
      {
        name: "Hifz 2026",
        status: "open",
        startDate: "2026-09-01",
        endDate: "2026-12-31",
        baseFee: 100,
        currency: "PKR",
        classes: [],
        faculty: [],
      } as never,
      options,
    );
    expect(draft.startDate).toBe("2026-09-01");
    expect(draft.endDate).toBe("2026-12-31");
    expect(draft.status).toBe("open");
  });

  it("does not invent an end date for an existing session that has none", () => {
    const draft = buildSessionDraftFromRecord(
      {
        name: "Legacy",
        status: "draft",
        startDate: "2026-01-01",
        endDate: "",
        classes: [],
        faculty: [],
      } as never,
      options,
    );
    expect(draft.endDate).toBe("");
  });
});
