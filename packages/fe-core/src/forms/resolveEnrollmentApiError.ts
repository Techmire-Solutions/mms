import { toApiError } from "../api/contractError";
import { isApiError } from "../api/errors";
import type { TranslationFunction } from "../i18n/types";
import { mapApiFormError } from "./serverFormErrors";
import { translateApiMessage } from "./translateValidationMessage";

const REASON_KEYS = {
  age_below: "enrollments.errors.reason.age_below",
  age_above: "enrollments.errors.reason.age_above",
  gender_mismatch: "enrollments.errors.reason.gender_mismatch",
  window_closed: "enrollments.errors.reason.window_closed",
} as const;

/** Names the failing class rules, or the general sentence when the server sent none. */
function ineligibleMessage(reasons: unknown, t: TranslationFunction): string {
  const known = (Array.isArray(reasons) ? reasons.map(String) : []).flatMap((reason) =>
    reason in REASON_KEYS ? [t(REASON_KEYS[reason as keyof typeof REASON_KEYS])] : [],
  );
  return known.length > 0 ? known.join(" ") : t("enrollments.errors.ineligible");
}

/**
 * Maps an enrollment API error to localized copy, preserving the deadline day carried in
 * `details.day`. The shared deadline helpers now return a stable i18n key + day instead of an
 * English sentence, so a raw `translateApiMessage` would render the `{day}` placeholder literal.
 */
export function resolveEnrollmentApiError(
  thrown: unknown,
  t: TranslationFunction,
): string | undefined {
  const error = toApiError(thrown);
  if (isApiError(error)) {
    const day = typeof error.details?.day === "string" ? error.details.day : undefined;
    switch (error.type) {
      case "add_deadline_passed":
        return t("enrollments.errors.addDeadlinePassed", { day: day ?? "" });
      case "drop_deadline_passed":
        return t("enrollments.errors.dropDeadlinePassed", { day: day ?? "" });
      case "ineligible":
        return ineligibleMessage(error.details?.reasons, t);
      default:
        break;
    }
  }
  return mapApiFormError(error, (message) => translateApiMessage(message, t)).message || undefined;
}
