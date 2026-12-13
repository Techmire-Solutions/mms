import type React from "react";
import { Award } from "lucide-react";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormCheckboxCard } from "@mms/ui";
import { SectionCard } from "@mms/ui";
import { FORM_INPUT } from "@mms/ui";
import { Input } from "@mms/ui";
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
    <SectionCard
      accentColor="primary"
      icon={Award}
      title={t("sessions.completion.criteriaTitle")}
      className="shadow-sm text-start"
    >
      <div className="space-y-4">
        <Field
          label={t("sessions.completion.minAttendance")}
          id="session-minAttendancePct"
          hint={t("sessions.completion.minAttendanceHint")}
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
    </SectionCard>
  );
}
