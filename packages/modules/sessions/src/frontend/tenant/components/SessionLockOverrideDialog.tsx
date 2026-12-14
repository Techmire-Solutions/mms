import React, { useState } from "react";
import { Lock } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { Textarea } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import {
  respondSessionLockOverride,
  useSessionLockOverridePrompt,
} from "../hooks/sessionLockOverridePrompt";

/** Asks Sessions-setup users for a reason before saving locked changes to a started session. */
export function SessionLockOverrideDialog(): React.JSX.Element | null {
  const { t } = useTranslation();
  const prompt = useSessionLockOverridePrompt();
  const [reason, setReason] = useState("");
  const [attempted, setAttempted] = useState(false);

  // Every new prompt starts with an empty reason (render-phase reset, no effect).
  const [prevPrompt, setPrevPrompt] = useState(prompt);
  if (prevPrompt !== prompt) {
    setPrevPrompt(prompt);
    if (prompt) {
      setReason("");
      setAttempted(false);
    }
  }

  if (!prompt) return null;
  const reasonInvalid = reason.trim().length < 3;
  const handleSave = () => {
    setAttempted(true);
    if (reasonInvalid) {
      scrollAndFocusFirstError(["session-lock-reason"]);
      return;
    }
    respondSessionLockOverride(reason.trim());
  };
  const fields = prompt.violations
    .map((code: any) => t(`sessions.lock.field.${code}` as any))
    .join(", ");

  return (
    <FormModal
      open
      onClose={() => respondSessionLockOverride(null)}
      title={t("sessions.lock.overrideTitle")}
      subtitle={t("sessions.lock.blocked", { fields })}
      icon={Lock}
      size="md"
      cancelLabel={t("common.cancel")}
      saveLabel={t("sessions.lock.override")}
      onSave={handleSave}
    >
      <div className="space-y-3 text-start">
        <p className="text-sm text-muted-foreground text-pretty">
          {t("sessions.lock.overrideDescription")}
        </p>
        <Field
          id="session-lock-reason"
          label={t("sessions.lock.overrideReason")}
          required
          error={attempted && reasonInvalid ? t("common.formPleaseFixErrors") : undefined}
        >
          <Textarea
            id="session-lock-reason"
            value={reason}
            maxLength={500}
            rows={3}
            onChange={(e) => {
              setReason(e.target.value);
            }}
          />
        </Field>
      </div>
    </FormModal>
  );
}
