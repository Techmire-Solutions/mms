import type React from "react";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormCheckboxCard, FORM_INPUT, Input } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionFormDraft } from "../lib/sessionFormShared";

/** Completion criteria (short courses): minimum attendance and a required exam pass. */
export function SessionCompletionCriteriaSection({
  sessionDraft,
  errors,
  disabled = false,
  onDraftChange,
}: {
  sessionDraft: SessionFormDraft;
  errors: Record<string, string>;
  /** Started session without override rights: completion inputs are historical. */
  disabled?: boolean;
  onDraftChange: (patch: Partial<SessionFormDraft>) => void;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <Field
        label={t("sessions.completion.minAttendance")}
        id="session-minAttendancePct"
        hint={
          disabled ? t("sessions.lock.fieldLockedHint") : t("sessions.completion.minAttendanceHint")
        }
        error={errors.minAttendancePct}
      >
        <Input
          id="session-minAttendancePct"
          name="minAttendancePct"
          inputMode="numeric"
          placeholder="—"
          className={FORM_INPUT}
          value={sessionDraft.minAttendancePct ?? ""}
          disabled={disabled}
          onChange={(event) => {
            const digits = event.target.value.replace(/[^0-9]/g, "").slice(0, 3);
            onDraftChange({
              minAttendancePct: digits ? String(Math.min(100, Number(digits))) : "",
            });
          }}
        />
      </Field>
      <FormCheckboxCard
        id="session-requiresExamPass"
        name="requiresExamPass"
        label={t("sessions.completion.requiresExamPass")}
        checked={sessionDraft.requiresExamPass ?? false}
        disabled={disabled}
        onCheckedChange={(checked) => onDraftChange({ requiresExamPass: checked })}
      />
    </div>
  );
}
