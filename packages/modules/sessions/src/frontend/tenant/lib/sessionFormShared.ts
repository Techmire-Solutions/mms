import {
  DEFAULT_CURRENCIES,
  WEEKDAY_NAMES,
  normalizeSessionStatus,
  type AppTranslationKey,
  type SessionEditViolation,
} from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { Session } from "./sessionsData";

export const SESSION_CURRENCIES = DEFAULT_CURRENCIES.map((currency) => currency.code);

/** Fallback session length (months) when the workspace preference is absent/invalid. */
export const DEFAULT_SESSION_DURATION_MONTHS = 12;

export type SessionFormDraft = Omit<Partial<Session>, "baseFee" | "minAttendancePct"> & {
  baseFee: string;
  /** Completion criterion as typed ("" = not required). */
  minAttendancePct?: string;
};

export type SessionFormSection = "basics" | "fee" | "days" | "completion" | "program";
export type SessionDisclosureKey = Exclude<SessionFormSection, "basics">;

/**
 * Which section owns a field. Used by the disclosure error indicator and by the error-summary
 * jump, which must open a collapsed section before focusing the offending control.
 */
const SESSION_FIELD_SECTIONS: Readonly<Record<string, SessionFormSection>> = {
  name: "basics",
  categoryId: "basics",
  status: "basics",
  startDate: "basics",
  endDate: "basics",
  baseFee: "fee",
  currency: "fee",
  workingDays: "days",
  minAttendancePct: "completion",
  requiresExamPass: "completion",
  programId: "program",
  description: "program",
};

export function sessionFieldSectionId(field: string): SessionFormSection {
  return SESSION_FIELD_SECTIONS[field] ?? "basics";
}

/** Stable DOM ids for the error-summary jump (mirrors the `Field` ids in the form). */
const SESSION_FIELD_IDS: Readonly<Record<string, string>> = {
  name: "session-name",
  categoryId: "session-category",
  programId: "session-program",
  status: "session-status",
  startDate: "session-start-date",
  endDate: "session-end-date",
  description: "session-description",
  baseFee: "session-baseFee",
  currency: "session-currency",
  minAttendancePct: "session-minAttendancePct",
  requiresExamPass: "session-requiresExamPass",
};

export function sessionFieldElementId(field: string): string | undefined {
  return SESSION_FIELD_IDS[field];
}

export function formatSessionFeeSummary(
  baseFee: string | undefined,
  currency: string | undefined,
  t: TranslationFunction,
): string {
  const num = Number(baseFee || 0);
  if (!Number.isFinite(num) || num <= 0) return t("sessions.form.summaryNoFee");
  const amount = currency ? `${currency} ${baseFee}` : String(baseFee);
  return t("sessions.form.perMonth", { amount });
}

export function formatSessionWorkingDaysSummary(
  workingDays: readonly string[] | undefined,
  language: string | undefined,
  t: TranslationFunction,
): string {
  const days = workingDays ?? [];
  if (days.length === 0) return t("sessions.form.summaryWorkingDaysDefault");
  const selected = new Set(days.map((d) => d.toLowerCase()));
  const shortFmt = new Intl.DateTimeFormat(language || "en", {
    weekday: "short",
    timeZone: "UTC",
  });
  const labels = WEEKDAY_NAMES.flatMap((name, index) =>
    selected.has(name) ? [shortFmt.format(Date.UTC(2023, 0, 1 + index))] : [],
  );
  return labels.length > 0 ? labels.join(", ") : t("sessions.form.summaryWorkingDaysDefault");
}

export function formatSessionCompletionSummary(
  minAttendancePct: string | undefined,
  requiresExamPass: boolean | undefined,
  t: TranslationFunction,
): string {
  const parts: string[] = [];
  if (minAttendancePct && minAttendancePct.trim() !== "") {
    parts.push(t("sessions.form.summaryAttendancePct", { pct: minAttendancePct.trim() }));
  }
  if (requiresExamPass) {
    parts.push(t("sessions.completion.requiresExamPass"));
  }
  return parts.length > 0 ? parts.join(" · ") : t("sessions.form.summaryNone");
}

export function formatSessionProgramSummary(
  programName: string | undefined,
  description: string | undefined,
  t: TranslationFunction,
): string {
  const parts: string[] = [];
  if (programName?.trim()) parts.push(programName.trim());
  if (description?.trim()) parts.push(t("sessions.form.summaryNotesAdded"));
  return parts.length > 0 ? parts.join(" · ") : t("sessions.form.summaryNone");
}

/**
 * Adds calendar months to an ISO date (`YYYY-MM-DD`), clamping to the last day of the
 * target month (Jan 31 + 1 month = Feb 28/29). Returns "" for malformed dates.
 */
export function addMonthsIso(iso: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match || !Number.isInteger(months)) return "";
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return "";

  const source = new Date(Date.UTC(year, monthIndex, day));
  if (
    source.getUTCFullYear() !== year ||
    source.getUTCMonth() !== monthIndex ||
    source.getUTCDate() !== day
  ) {
    return "";
  }

  const total = monthIndex + months;
  const targetYear = year + Math.floor(total / 12);
  const targetMonth = ((total % 12) + 12) % 12;
  const daysInTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, daysInTarget);
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${targetYear}-${pad(targetMonth + 1)}-${pad(targetDay)}`;
}

/** Parses the Sessions `defaultDuration` preference (months) into a safe 1–120 value. */
export function normalizeDefaultDuration(raw: unknown): number {
  const parsed = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? ""), 10);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 120
    ? parsed
    : DEFAULT_SESSION_DURATION_MONTHS;
}

const KNOWN_LOCK_FIELDS: ReadonlySet<string> = new Set<SessionEditViolation>([
  "readOnly",
  "startDate",
  "endDate",
  "category",
  "program",
  "classRemoved",
  "sectionRemoved",
  "eligibility",
  "capacityBelowEnrolled",
  "criteria",
  "pastTimetable",
]);

const SESSION_LOCK_MESSAGE = /^This session has started;\s*locked changes:\s*(.+)$/i;

/**
 * Turns the backend's `session_locked` message (`…locked changes: startDate, criteria`)
 * into localized field labels. Unknown code lists fall through to the raw server copy.
 */
export function resolveSessionLockMessage(message: string, t: TranslationFunction): string | null {
  const match = SESSION_LOCK_MESSAGE.exec(message.trim());
  if (!match) return null;
  const codes = match[1]
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean);
  if (codes.length === 0 || codes.some((code) => !KNOWN_LOCK_FIELDS.has(code))) return null;
  const fields = codes
    .map((code) => t(`sessions.lock.field.${code}` as AppTranslationKey))
    .join(", ");
  return t("sessions.lock.blocked", { fields });
}

export interface SessionFormDraftSourceOptions {
  defaultCurrency: string;
  /** Workspace business day (`YYYY-MM-DD`) — never the device clock. */
  today: string;
  defaultDurationMonths: number;
}

/**
 * Seeds the editable draft. Brand-new sessions get the workspace day and a suggested
 * end date from the workspace's default duration; edit/copy keep their stored dates.
 */
export function buildSessionDraftFromRecord(
  session: Session | null | undefined,
  options: SessionFormDraftSourceOptions,
): SessionFormDraft {
  const isExisting = Boolean(session);
  const startDate = session?.startDate || options.today;
  const endDate = isExisting
    ? (session?.endDate ?? "")
    : addMonthsIso(startDate, normalizeDefaultDuration(options.defaultDurationMonths));

  return {
    name: session?.name ?? "",
    categoryId: session?.categoryId ?? "",
    programId: session?.programId ?? "",
    status: session?.status ? normalizeSessionStatus(session.status) : "draft",
    startDate,
    endDate,
    workingDays: session?.workingDays ?? [],
    baseFee: session?.baseFee == null ? "" : String(session.baseFee),
    currency: session?.currency ?? options.defaultCurrency,
    description: session?.description ?? "",
    minAttendancePct: session?.minAttendancePct == null ? "" : String(session.minAttendancePct),
    requiresExamPass: session?.requiresExamPass ?? false,
    faculty: session?.faculty ?? [],
    classes: session?.classes ?? [],
  };
}

/** Stable snapshot for FormModal dirty detection (editable fields only). */
export function sessionFormDraftSnapshot(draft: SessionFormDraft): string {
  return JSON.stringify({
    name: draft.name ?? "",
    categoryId: draft.categoryId ?? "",
    programId: draft.programId ?? "",
    status: draft.status ?? "",
    startDate: draft.startDate ?? "",
    endDate: draft.endDate ?? "",
    workingDays: draft.workingDays ?? [],
    baseFee: draft.baseFee ?? "",
    currency: draft.currency ?? "",
    description: draft.description ?? "",
    minAttendancePct: draft.minAttendancePct ?? "",
    requiresExamPass: draft.requiresExamPass ?? false,
  });
}
