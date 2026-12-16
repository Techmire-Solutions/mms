import type { ClassDetailDisclosureId, ClassDetailTabId } from "./types";

/** Maps a flat validation error key to its owning Class FormModal tab. */
export function classErrorTab(key: string): ClassDetailTabId {
  if (key.startsWith("facultyRoles.") || key.startsWith("section.")) return "people";
  if (key.startsWith("fee.") || key.startsWith("discount.")) return "fees";
  if (
    key.startsWith("schedule.") ||
    key.startsWith("period.") ||
    key.startsWith("budget.") ||
    key.startsWith("refreshment.") ||
    key === "scholarshipPercentage"
  ) {
    return "more";
  }
  return "basics";
}

/** Identifies which collapsible disclosure holds a validation error key, if any. */
export function classErrorDisclosure(key: string): ClassDetailDisclosureId | undefined {
  if (key === "minAge" || key === "maxAge" || key === "maxStudents") return "admissionRules";
  if (key.startsWith("schedule.") || key.startsWith("period.")) return "schedule";
  if (key.startsWith("budget.") || key.startsWith("refreshment.")) return "budget";
  if (key === "scholarshipPercentage") return "scholarship";
  return undefined;
}

/** Maps a flat validation error key to the focusable DOM element id in the tab body. */
export function classErrorElementId(key: string): string | undefined {
  if (key === "name") return "class-name";
  if (key === "minAge") return "class-min-age";
  if (key === "maxAge") return "class-max-age";
  if (key === "maxStudents") return "class-capacity";
  if (key === "scholarshipPercentage") return "sch-pct";
  if (key.startsWith("facultyRoles.")) {
    const roleName = /^facultyRoles\.([^.]+)\.name$/.exec(key);
    if (roleName) return `class-faculty-role-name-${roleName[1]}`;
    const member = /^facultyRoles\.[^.]+\.members\.([^.]+)/.exec(key);
    if (member) return `class-faculty-member-${member[1]}`;
    const role = /^facultyRoles\.([^.]+)/.exec(key);
    if (role) return `class-faculty-role-${role[1]}`;
  }
  const section = /^section\.([^.]+)\.(name|capacity|room)$/.exec(key);
  if (section) return `section-${section[2]}-${section[1]}`;
  const fee = /^fee\.([^.]+)\.amount$/.exec(key);
  if (fee) return `fee-amount-${fee[1]}`;
  const discount = /^discount\.([^.]+)\.percentage$/.exec(key);
  if (discount) return `discount-pct-${discount[1]}`;
  const schedule = /^schedule\.([^.]+)\.(startDate|endDate)$/.exec(key);
  if (schedule) {
    return schedule[2] === "startDate"
      ? `schedule-start-${schedule[1]}`
      : `schedule-end-${schedule[1]}`;
  }
  const budget = /^budget\.([^.]+)\.amount$/.exec(key);
  if (budget) return `budget-amount-${budget[1]}`;
  const refreshment = /^refreshment\.([^.]+)\.amount$/.exec(key);
  if (refreshment) return `refreshment-price-${refreshment[1]}`;
  const period = /^period\.([^.]+)\.time$/.exec(key);
  if (period) return `period-subject-${period[1]}`;
  return undefined;
}

export function wrapDraftActionsWithErrorClear<
  T extends {
    removeFeeRow: (id: string) => void;
    updateFeeRow: (id: string, patch: never) => void;
    removeDiscountRow: (id: string) => void;
    updateDiscountRow: (id: string, patch: never) => void;
    removeScheduleRow: (id: string) => void;
    updateScheduleRow: (id: string, patch: never) => void;
    removePeriodRow: (id: string) => void;
    updatePeriodRow: (id: string, patch: never) => void;
    removeBudgetRow: (id: string) => void;
    updateBudgetRow: (id: string, patch: never) => void;
    removeRefreshmentRow: (id: string) => void;
    updateRefreshmentRow: (id: string, patch: never) => void;
    updateScholarship: (patch: never) => void;
  },
>(actions: T, clearKeys: (...keys: string[]) => void): T {
  const wrapId =
    <A extends unknown[]>(
      fn: (id: string, ...rest: A) => void,
      keysFor: (id: string) => string[],
    ) =>
    (id: string, ...rest: A) => {
      fn(id, ...rest);
      clearKeys(...keysFor(id));
    };
  return {
    ...actions,
    removeFeeRow: wrapId(actions.removeFeeRow, (id) => [`fee.${id}.amount`]),
    updateFeeRow: wrapId(actions.updateFeeRow, (id) => [`fee.${id}.amount`]),
    removeDiscountRow: wrapId(actions.removeDiscountRow, (id) => [`discount.${id}.percentage`]),
    updateDiscountRow: wrapId(actions.updateDiscountRow, (id) => [`discount.${id}.percentage`]),
    removeScheduleRow: wrapId(actions.removeScheduleRow, (id) => [
      `schedule.${id}.startDate`,
      `schedule.${id}.endDate`,
    ]),
    updateScheduleRow: wrapId(actions.updateScheduleRow, (id) => [
      `schedule.${id}.startDate`,
      `schedule.${id}.endDate`,
    ]),
    removePeriodRow: wrapId(actions.removePeriodRow, (id) => [`period.${id}.time`]),
    updatePeriodRow: wrapId(actions.updatePeriodRow, (id) => [`period.${id}.time`]),
    removeBudgetRow: wrapId(actions.removeBudgetRow, (id) => [`budget.${id}.amount`]),
    updateBudgetRow: wrapId(actions.updateBudgetRow, (id) => [`budget.${id}.amount`]),
    removeRefreshmentRow: wrapId(actions.removeRefreshmentRow, (id) => [
      `refreshment.${id}.amount`,
    ]),
    updateRefreshmentRow: wrapId(actions.updateRefreshmentRow, (id) => [
      `refreshment.${id}.amount`,
    ]),
    updateScholarship: ((patch: never) => {
      actions.updateScholarship(patch);
      clearKeys("scholarshipPercentage");
    }) as T["updateScholarship"],
  };
}
