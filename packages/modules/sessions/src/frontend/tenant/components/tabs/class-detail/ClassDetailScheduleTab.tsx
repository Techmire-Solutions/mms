import React from "react";
import { Clock } from "lucide-react";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { TimePicker } from "@mms/ui/app/TimePicker";
import {
  EditableMultiSelect,
  FieldErrorMessage,
  FormCardTypeSelect,
  FormCollectionShell,
  FormListFieldCard,
  FormSelect,
  TYPE_SELECT_WIDTH,
} from "@mms/fe-core/components/FormPrimitives";
import { useTranslation } from "@mms/fe-core/i18n";
import { AcademicCatalogSelect } from "../../../../components/AcademicCatalogSelect.js";
import { useModulePermissions } from "../../../host/usePermissions";
import {
  formatFacultyDisplayName,
  SESSIONS_MODULE_MANIFEST,
  type AcademicCatalogItem,
  type FacultyMember,
} from "@mms/contracts";
import type { SessionClassSchedule, SessionClassTimetablePeriod } from "../../../lib/sessionsData";

interface ClassDetailScheduleTabProps {
  schedules: SessionClassSchedule[];
  periods: SessionClassTimetablePeriod[];
  allFaculty?: FacultyMember[];
  errors?: Record<string, string>;
  onAddSchedule: () => void;
  onRemoveSchedule: (id: string) => void;
  onUpdateSchedule: (id: string, patch: Partial<SessionClassSchedule>) => void;
  onAddPeriod: () => void;
  onRemovePeriod: (id: string) => void;
  onUpdatePeriod: (id: string, patch: Partial<SessionClassTimetablePeriod>) => void;
}

function buildUniqueFacultyLabels(facultyMembers: readonly FacultyMember[]): {
  labelById: ReadonlyMap<string, string>;
  idByLabel: ReadonlyMap<string, string>;
} {
  const counts = new Map<string, number>();
  for (const member of facultyMembers) {
    const base = formatFacultyDisplayName(member);
    counts.set(base, (counts.get(base) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  const labelById = new Map<string, string>();
  const idByLabel = new Map<string, string>();
  for (const member of facultyMembers) {
    const id = String(member.id);
    const base = formatFacultyDisplayName(member);
    const total = counts.get(base) ?? 1;
    const index = (seen.get(base) ?? 0) + 1;
    seen.set(base, index);
    const label = total > 1 ? `${base} (#${index})` : base;
    labelById.set(id, label);
    idByLabel.set(label, id);
  }
  return { labelById, idByLabel };
}

export function ClassDetailScheduleTab({
  schedules,
  periods,
  allFaculty = [],
  errors = {},
  onAddSchedule,
  onRemoveSchedule,
  onUpdateSchedule,
  onAddPeriod,
  onRemovePeriod,
  onUpdatePeriod,
}: ClassDetailScheduleTabProps): React.JSX.Element {
  const { canEditSetup: canCreateSubject } = useModulePermissions(SESSIONS_MODULE_MANIFEST);
  const { t } = useTranslation();
  const facultyMembers = allFaculty;
  const { labelById, idByLabel } = buildUniqueFacultyLabels(facultyMembers);

  return (
    <div className="space-y-6">
      <FormCollectionShell
        isEmpty={schedules.length === 0}
        emptyMessage={t("sessions.classes.detail.schedule.empty")}
        addLabel={t("sessions.classes.detail.schedule.add")}
        onAdd={onAddSchedule}
        listKey="class-schedules"
      >
        {schedules.map((sch, index) => {
          const startError = errors[`schedule.${sch.id}.startDate`];
          const endError = errors[`schedule.${sch.id}.endDate`];
          return (
            <FormListFieldCard
              key={sch.id}
              id={sch.id}
              index={index}
              typeSelect={
                <FormCardTypeSelect label={t("sessions.classes.detail.schedule.title")}>
                  <FormSelect
                    id={`sch-type-${sch.id}`}
                    name="scheduleType"
                    aria-label={t("sessions.classes.detail.schedule.title")}
                    value={sch.scheduleType?.toLowerCase() || "daily"}
                    onChange={(val) => onUpdateSchedule(sch.id, { scheduleType: val })}
                    options={[
                      { value: "daily", label: t("sessions.classes.detail.schedule.daily") },
                      { value: "weekly", label: t("sessions.classes.detail.schedule.weekly") },
                      { value: "monthly", label: t("sessions.classes.detail.schedule.monthly") },
                      { value: "custom", label: t("sessions.classes.detail.schedule.custom") },
                    ]}
                    className={TYPE_SELECT_WIDTH}
                  />
                </FormCardTypeSelect>
              }
              removeLabel={`${t("sessions.classes.detail.removeItem")} ${
                sch.scheduleType || t("sessions.classes.detail.schedule.title")
              }`}
              onRemove={() => onRemoveSchedule(sch.id)}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <DatePicker
                    id={`schedule-start-${sch.id}`}
                    value={sch.startDate}
                    onChange={(value) => onUpdateSchedule(sch.id, { startDate: value })}
                    aria-label={t("common.startDate")}
                    aria-invalid={Boolean(startError)}
                    className="text-xs"
                  />
                  <span className="text-xs text-muted-foreground">
                    {t("sessions.classes.detail.to")}
                  </span>
                  <DatePicker
                    id={`schedule-end-${sch.id}`}
                    value={sch.endDate}
                    min={sch.startDate || undefined}
                    onChange={(value) => onUpdateSchedule(sch.id, { endDate: value })}
                    aria-label={t("common.endDate")}
                    aria-invalid={Boolean(endError)}
                    className="text-xs"
                  />
                </div>
                <FieldErrorMessage message={startError} />
                <FieldErrorMessage message={endError} />
              </div>
            </FormListFieldCard>
          );
        })}
      </FormCollectionShell>

      <FormCollectionShell
        title={t("sessions.classes.detail.timetable.title")}
        icon={Clock}
        isEmpty={periods.length === 0}
        emptyMessage={t("sessions.classes.detail.timetable.empty")}
        addLabel={t("sessions.classes.detail.timetable.add")}
        onAdd={onAddPeriod}
        listKey="class-periods"
      >
        {periods.map((period, index) => {
          const periodError = errors[`period.${period.id}.time`];
          const selectedFacultyId =
            period.facultyId ||
            String(
              facultyMembers.find(
                (member) =>
                  formatFacultyDisplayName(member) === period.facultyName ||
                  (member.name || "").trim() === period.facultyName,
              )?.id ?? "",
            );

          return (
            <FormListFieldCard
              key={period.id}
              id={period.id}
              index={index}
              removeLabel={`${t("sessions.classes.detail.removeItem")} ${
                period.startTime || t("sessions.classes.detail.timetable.title")
              }`}
              onRemove={() => onRemovePeriod(period.id)}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <TimePicker
                    value={period.startTime}
                    onChange={(value) => onUpdatePeriod(period.id, { startTime: value })}
                    aria-label={t("sessions.timetable.form.startTime")}
                    className="w-28 text-xs"
                  />
                  <span className="text-xs text-muted-foreground">–</span>
                  <TimePicker
                    value={period.endTime}
                    onChange={(value) => onUpdatePeriod(period.id, { endTime: value })}
                    aria-label={t("sessions.timetable.form.endTime")}
                    className="w-28 text-xs"
                  />
                  <div className="min-w-40 flex-1">
                    <AcademicCatalogSelect
                      kind="subjects"
                      id={`period-subject-${period.id}`}
                      name="subjectId"
                      aria-label={t("sessions.classes.detail.timetable.subjectPlaceholder")}
                      aria-invalid={Boolean(periodError)}
                      value={period.subjectId ?? ""}
                      onChange={(subjectId: string, subject: AcademicCatalogItem | null) =>
                        onUpdatePeriod(period.id, { subjectId, subject: subject?.name ?? "" })
                      }
                      canCreate={canCreateSubject}
                    />
                  </div>
                  <FormSelect
                    id={`period-faculty-${period.id}`}
                    name="facultyId"
                    aria-label={t("sessions.classes.detail.timetable.selectFaculty")}
                    value={selectedFacultyId}
                    onChange={(facultyId) => {
                      const found = facultyMembers.find(
                        (member) => String(member.id) === facultyId,
                      );
                      onUpdatePeriod(period.id, {
                        facultyId,
                        facultyName: found ? formatFacultyDisplayName(found) : "",
                      });
                    }}
                    options={[
                      { value: "", label: t("sessions.classes.detail.timetable.selectFaculty") },
                      ...facultyMembers.map((member) => ({
                        value: String(member.id),
                        label: formatFacultyDisplayName(member),
                      })),
                    ]}
                    className="w-44 min-w-40 shrink-0 text-xs"
                  />
                </div>
                <EditableMultiSelect
                  id={`period-assistants-${period.id}`}
                  placeholder={t("sessions.periods.assistants")}
                  options={facultyMembers
                    .filter((m) => String(m.id) !== selectedFacultyId)
                    .map((m) => labelById.get(String(m.id)) ?? formatFacultyDisplayName(m))}
                  values={(period.assistantFacultyIds ?? [])
                    .map((id) => labelById.get(String(id)))
                    .filter((label): label is string => Boolean(label))}
                  onChange={(labels) =>
                    onUpdatePeriod(period.id, {
                      assistantFacultyIds: labels
                        .map((label) => idByLabel.get(label))
                        .filter((id): id is string => Boolean(id)),
                    })
                  }
                  maxVisible={3}
                />
                <FieldErrorMessage message={periodError} />
              </div>
            </FormListFieldCard>
          );
        })}
      </FormCollectionShell>
    </div>
  );
}
