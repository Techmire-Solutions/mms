import React from "react";
import { WorkingDaysPicker } from "@mms/fe-core/components/WorkingDaysPicker";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionFormDraft } from "../lib/sessionFormShared";

export interface SessionScheduleSectionProps {
  sessionDraft: SessionFormDraft;
  /** Started session without override rights: teaching days are historical inputs. */
  disabled?: boolean;
  onDraftChange: (patch: Partial<SessionFormDraft>) => void;
}

/** Optional weekly teaching days for this session (e.g. weekend-only short courses). */
export function SessionScheduleSection({
  sessionDraft,
  disabled = false,
  onDraftChange,
}: SessionScheduleSectionProps): React.JSX.Element {
  const { t } = useTranslation();
  const description = disabled
    ? `${t("sessions.lock.fieldLockedHint")}. ${t("sessions.form.workingDaysHint")}`
    : t("sessions.form.workingDaysHint");

  return (
    <WorkingDaysPicker
      label={t("sessions.form.workingDays")}
      description={description}
      value={sessionDraft.workingDays ?? []}
      disabled={disabled}
      onChange={(workingDays) => onDraftChange({ workingDays })}
    />
  );
}
