import React from "react";
import { CalendarDays } from "lucide-react";
import { SectionCard } from "@mms/ui";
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
  return (
    <SectionCard
      accentColor="primary"
      icon={CalendarDays}
      title={t("sessions.form.sectionSchedule")}
      className="shadow-sm text-start"
    >
      <WorkingDaysPicker
        label={t("sessions.form.workingDays")}
        description={t("sessions.form.workingDaysHint")}
        value={sessionDraft.workingDays ?? []}
        disabled={disabled}
        onChange={(workingDays) => onDraftChange({ workingDays })}
      />
    </SectionCard>
  );
}
