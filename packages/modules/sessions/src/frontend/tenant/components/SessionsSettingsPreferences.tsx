import React from "react";
import { normalizeSessionsViewLayout, type SessionsSettings } from "@mms/contracts";
import { FORM_INPUT } from "@mms/ui";
import { Input } from "@mms/ui";
import { ToggleRow } from "@mms/ui";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { CompactSegmentedControl } from "@mms/ui/app/CompactSegmentedControl";
import { useTranslation } from "@mms/fe-core/i18n";
import { useSessionTerms } from "../hooks/useSessionTerm";

export interface SessionsSettingsPreferencesProps {
  settingsDraft: SessionsSettings;
  upd: <K extends keyof SessionsSettings>(field: K, value: SessionsSettings[K]) => void;
  durationError?: string;
}

export function SessionsSettingsPreferences({
  settingsDraft,
  upd,
  durationError,
}: SessionsSettingsPreferencesProps): React.JSX.Element {
  const { t } = useTranslation();
  const { singular: sessionTerm, plural: sessionPlural } = useSessionTerms();

  return (
    <div className="space-y-4 text-start">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field
          label={t("sessions.settings.defaultDuration")}
          id="defaultDuration"
          error={durationError}
          required
        >
          <Input
            id="defaultDuration"
            name="defaultDuration"
            type="text"
            inputMode="numeric"
            min="1"
            className={FORM_INPUT}
            value={settingsDraft.defaultDuration || ""}
            onChange={(event) => upd("defaultDuration", event.target.value)}
          />
        </Field>
        <Field label={t("sessions.settings.academicYear")} id="academicYear">
          <Input
            id="academicYear"
            name="academicYear"
            type="text"
            className={FORM_INPUT}
            value={settingsDraft.academicYear || ""}
            onChange={(event) => upd("academicYear", event.target.value)}
            placeholder={t("sessions.settings.academicYearPlaceholder")}
          />
        </Field>
      </div>

      <div className="space-y-2 pt-2 border-t border-border/60">
        <ToggleRow
          label={t("sessions.settings.allowOverlap", { terms: sessionPlural })}
          description={t("sessions.settings.allowOverlapHint", { terms: sessionPlural })}
          value={settingsDraft.allowOverlap}
          onChange={(value) => upd("allowOverlap", value)}
        />
        <ToggleRow
          label={t("sessions.settings.archiveOld", { terms: sessionPlural })}
          description={t("sessions.settings.archiveOldHint", { terms: sessionPlural })}
          value={settingsDraft.archiveOldSessions}
          onChange={(value) => upd("archiveOldSessions", value)}
        />
        <ToggleRow
          label={t("sessions.settings.requireBudget")}
          description={t("sessions.settings.requireBudgetHint", { term: sessionTerm })}
          value={settingsDraft.requireBudget}
          onChange={(value) => upd("requireBudget", value)}
        />
        <ToggleRow
          label={t("sessions.settings.timetableConflict")}
          description={t("sessions.settings.timetableConflictHint")}
          value={settingsDraft.timetableConflictCheck}
          onChange={(value) => upd("timetableConflictCheck", value)}
        />
        <ToggleRow
          label={t("sessions.settings.notifyOnStart", { term: sessionTerm })}
          description={t("sessions.settings.notifyOnStartHint", { term: sessionTerm })}
          value={settingsDraft.notifyOnSessionStart}
          onChange={(value) => upd("notifyOnSessionStart", value)}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div className="min-w-0">
            <p className="m-0 text-sm font-semibold text-foreground">
              {t("sessions.settings.defaultViewLayout")}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("sessions.settings.defaultViewLayoutHint", { terms: sessionPlural })}
            </p>
          </div>
          <CompactSegmentedControl
            value={normalizeSessionsViewLayout(settingsDraft.defaultViewLayout)}
            onChange={(value) => upd("defaultViewLayout", value)}
            options={[
              { value: "table", label: t("sessions.settings.tableView") },
              { value: "cards", label: t("sessions.settings.cardGrid") },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
