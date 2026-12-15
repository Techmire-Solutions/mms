/** Academic calendar exception kinds and scopes (shared by the write and transfer contracts). */
export const ACADEMIC_CALENDAR_EVENT_KINDS = [
  "holiday",
  "makeup_day",
  "exam_period",
  "event",
] as const;
export type AcademicCalendarEventKind = (typeof ACADEMIC_CALENDAR_EVENT_KINDS)[number];

/** Narrowest scope wins: section > class > session > workspace. */
export const ACADEMIC_CALENDAR_SCOPES = ["workspace", "session", "class", "section"] as const;
export type AcademicCalendarScope = (typeof ACADEMIC_CALENDAR_SCOPES)[number];
