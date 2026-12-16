import { ClassInsertSchema, isValidIsoDate, type Class } from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { CLASS_DETAIL_TABS } from "./classDetailTabs";
import { classErrorTab } from "./classErrorRouting";
import type { ClassDetailTabId } from "./types";

const TAB_ORDER: readonly ClassDetailTabId[] = CLASS_DETAIL_TABS.map((tab) => tab.id);

/**
 * Client-side class-form validation; returns field errors keyed by form field (with specific,
 * user-facing messages) and the first tab in display order (`CLASS_DETAIL_TABS`) that owns one.
 *
 * Shape and bounds come from `ClassInsertSchema` (single source of truth), mapped back to flat
 * keys. A second pass checks cross-field/derived rules: age-range order, capacity vs. live
 * enrollments, section-name uniqueness, positive fee/budget amounts, HH:mm period times, and
 * non-reversed schedule dates.
 */
export function validateClassDraft(
  draft: Class,
  t: TranslationFunction,
): { errors: Record<string, string>; tab: ClassDetailTabId } {
  const errors: Record<string, string> = {};
  const erroredTabs = new Set<ClassDetailTabId>();
  const setError = (key: string, message: string) => {
    if (!errors[key]) errors[key] = message;
    erroredTabs.add(classErrorTab(key));
  };

  const parsed = ClassInsertSchema.safeParse(draft);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [top, index, field] = issue.path as [string, number, string];
      if (top === "sections") {
        const section = draft.sections?.[index];
        if (!section?.id) continue;
        if (field === "name") {
          setError(
            `section.${section.id}.name`,
            t("sessions.classes.validation.sectionNameRequired"),
          );
        } else if (field === "capacity") {
          setError(
            `section.${section.id}.capacity`,
            t("sessions.classes.validation.sectionCapacityInvalid"),
          );
        } else if (field === "room") {
          setError(
            `section.${section.id}.room`,
            t("sessions.classes.validation.sectionRoomTooLong"),
          );
        }
      } else if (top === "discounts") {
        const discount = draft.discounts?.[index];
        if (discount?.id && field === "percentage") {
          setError(
            `discount.${discount.id}.percentage`,
            t("sessions.classes.validation.discountPctRange"),
          );
        }
      } else if (top === "refreshments") {
        const refreshment = draft.refreshments?.[index];
        if (refreshment?.id && (field === "quantity" || field === "pricePerUnit")) {
          setError(
            `refreshment.${refreshment.id}.amount`,
            t("sessions.classes.validation.refreshmentInvalid"),
          );
        }
      } else if (top === "scholarships") {
        if (field === "percentage") {
          setError("scholarshipPercentage", t("sessions.classes.validation.scholarshipPctRange"));
        }
      } else if (top === "facultyRoles") {
        const role = draft.facultyRoles?.[index];
        if (!role) continue;
        if (field === "members") {
          const member = role.members?.[Number((issue.path as unknown[])[3])];
          const memberField = String((issue.path as unknown[])[4] ?? "facultyId");
          if (member) {
            const message =
              memberField === "isPrimary"
                ? t("sessions.classes.validation.singlePrimaryOnly")
                : t("sessions.classes.validation.facultyMemberDuplicate");
            setError(`facultyRoles.${role.id}.members.${member.id}.${memberField}`, message);
          }
        } else {
          setError(
            `facultyRoles.${role.id}.${field ?? "name"}`,
            t("sessions.classes.validation.roleNameRequired"),
          );
        }
      }
    }
  }

  // Business rules (cross-field / derived) not owned by the shared schema.
  if (!draft.name?.trim()) {
    setError("name", t("sessions.classes.validation.nameRequired"));
  }
  if (draft.minAge > 0 && draft.maxAge > 0 && draft.minAge > draft.maxAge) {
    setError("maxAge", t("sessions.classes.validation.maxAgeBeforeMin"));
  }
  if ((draft.maxStudents ?? 0) < (draft.enrolled ?? 0)) {
    setError(
      "maxStudents",
      t("sessions.classes.validation.capacityBelowEnrolled", { count: draft.enrolled ?? 0 }),
    );
  }

  const sectionNames = new Set<string>();
  for (const section of draft.sections ?? []) {
    const name = section.name?.trim() ?? "";
    const nameKey = name.toUpperCase();
    if (!name) {
      setError(`section.${section.id}.name`, t("sessions.classes.validation.sectionNameRequired"));
    } else if (sectionNames.has(nameKey)) {
      setError(
        `section.${section.id}.name`,
        t("sessions.classes.validation.sectionNameDuplicate", { name }),
      );
    }
    if (name) sectionNames.add(nameKey);
  }

  for (const schedule of draft.schedules ?? []) {
    if (schedule.startDate && !isValidIsoDate(schedule.startDate)) {
      setError(`schedule.${schedule.id}.startDate`, t("sessions.classes.validation.invalidDate"));
    }
    if (schedule.endDate && !isValidIsoDate(schedule.endDate)) {
      setError(`schedule.${schedule.id}.endDate`, t("sessions.classes.validation.invalidDate"));
    }
    if (
      schedule.startDate &&
      schedule.endDate &&
      isValidIsoDate(schedule.startDate) &&
      isValidIsoDate(schedule.endDate) &&
      schedule.endDate < schedule.startDate
    ) {
      setError(
        `schedule.${schedule.id}.endDate`,
        t("sessions.classes.validation.scheduleEndBeforeStart"),
      );
    }
  }

  for (const timetable of draft.timetables ?? []) {
    for (const period of timetable.periods ?? []) {
      if (
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(period.startTime) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(period.endTime) ||
        period.startTime >= period.endTime ||
        !period.subject?.trim()
      ) {
        setError(`period.${period.id}.time`, t("sessions.classes.validation.periodInvalid"));
      }
    }
  }

  for (const fee of draft.fees ?? []) {
    if (!(Number(fee.amount) > 0)) {
      setError(`fee.${fee.id}.amount`, t("sessions.classes.validation.feeAmountPositive"));
    }
  }

  for (const budget of draft.budgets ?? []) {
    if (!(Number(budget.amount) > 0)) {
      setError(`budget.${budget.id}.amount`, t("sessions.classes.validation.budgetAmountPositive"));
    }
  }

  const tab = TAB_ORDER.find((id) => erroredTabs.has(id)) ?? "basics";
  return { errors, tab };
}
