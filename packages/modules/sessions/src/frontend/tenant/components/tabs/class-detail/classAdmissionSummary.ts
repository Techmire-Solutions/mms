import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { Class } from "../../../lib/sessionsData";

/** Concise one-line summary for the collapsed Admission rules disclosure on Class Basics. */
export function formatClassAdmissionSummary(
  classDraft: Pick<
    Class,
    | "minAge"
    | "maxAge"
    | "maxStudents"
    | "ageCalculationDate"
    | "enrollmentDeadline"
    | "dropDeadline"
  >,
  t: TranslationFunction,
): string {
  const parts: string[] = [];
  const min = classDraft.minAge ?? 0;
  const max = classDraft.maxAge ?? 0;
  if (min > 0 && max > 0) {
    parts.push(t("sessions.classes.form.admissionAgeRange", { min, max }));
  } else if (min > 0) {
    parts.push(t("sessions.classes.form.admissionAgeMin", { min }));
  } else if (max > 0) {
    parts.push(t("sessions.classes.form.admissionAgeMax", { max }));
  }
  if ((classDraft.maxStudents ?? 0) > 0) {
    parts.push(t("sessions.classes.form.admissionMaxStudents", { count: classDraft.maxStudents }));
  }
  if (classDraft.enrollmentDeadline || classDraft.dropDeadline || classDraft.ageCalculationDate) {
    parts.push(t("sessions.classes.form.admissionDeadlinesSet"));
  }
  return parts.length > 0 ? parts.join(" · ") : t("sessions.classes.form.admissionRulesNone");
}
