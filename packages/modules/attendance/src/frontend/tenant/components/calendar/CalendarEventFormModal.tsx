import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import React, { useState } from "react";
import { CalendarPlus } from "lucide-react";
import {
  ACADEMIC_CALENDAR_EVENT_KINDS,
  academicCalendarEventWriteSchema,
  type AcademicCalendarEvent,
  type AcademicCalendarEventKind,
  type AcademicCalendarEventWrite,
} from "@mms/contracts";
import { Field, FormSelect } from "@mms/fe-core/components/FormPrimitives";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { FORM_INPUT } from "@mms/ui";
import { Input } from "@mms/ui";
import { Textarea } from "@mms/ui";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { useTranslation } from "@mms/fe-core/i18n";
import { CalendarEventScopeFields, type CalendarEventScopeValue } from "./CalendarEventScopeFields";
import { validateAttendanceDraft } from "../../lib/attendanceFormValidation";

export interface CalendarEventFormModalProps {
  open: boolean;
  /** Event being edited; null creates a new one. */
  entry: AcademicCalendarEvent | null;
  initialDraft?: Partial<AcademicCalendarEvent> | null;
  /** Prefill for a new event (e.g. the day clicked in the month view). */
  initialDate?: string;
  isPending: boolean;
  onClose: () => void;
  /** Resolves true when saved (modal closes), false to keep it open. */
  onSave: (body: AcademicCalendarEventWrite) => Promise<boolean>;
}

const EMPTY_SCOPE: CalendarEventScopeValue = {
  scope: "workspace",
  sessionId: "",
  classId: "",
  sectionId: "",
};

/** Create/edit a holiday, make-up day, exam period or event. */
export function CalendarEventFormModal({
  open,
  entry,
  initialDraft = null,
  initialDate = "",
  isPending,
  onClose,
  onSave,
}: CalendarEventFormModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<AcademicCalendarEventKind>("holiday");
  const [startOn, setStartOn] = useState("");
  const [endOn, setEndOn] = useState("");
  const [scope, setScope] = useState<CalendarEventScopeValue>(EMPTY_SCOPE);
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevEntry, setPrevEntry] = useState(entry);
  const [prevInitialDraft, setPrevInitialDraft] = useState(initialDraft);

  if (prevOpen !== open || prevEntry !== entry || prevInitialDraft !== initialDraft) {
    setPrevOpen(open);
    setPrevEntry(entry);
    setPrevInitialDraft(initialDraft);
    if (open) {
      const seed = entry ?? initialDraft;
      setTitle(seed?.title ?? "");
      setKind(seed?.kind ?? "holiday");
      setStartOn(seed?.startOn ?? initialDate);
      setEndOn(seed?.endOn ?? initialDate);
      setScope(
        seed && seed.scope
          ? {
              scope: seed.scope,
              sessionId: seed.sessionId ?? "",
              classId: seed.classId ?? "",
              sectionId: seed.sectionId ?? "",
            }
          : EMPTY_SCOPE,
      );
      setNotes(seed?.notes ?? "");
      setFieldErrors({});
      setFormError("");
    }
  }

  const rangeInvalid = Boolean(startOn && endOn && endOn < startOn);
  const scopeIncomplete =
    (scope.scope !== "workspace" && !scope.sessionId) ||
    ((scope.scope === "class" || scope.scope === "section") && !scope.classId) ||
    (scope.scope === "section" && !scope.sectionId);
  const isDirty = entry
    ? title !== entry.title ||
      kind !== entry.kind ||
      startOn !== entry.startOn ||
      endOn !== entry.endOn ||
      scope.scope !== entry.scope ||
      scope.sessionId !== (entry.sessionId ?? "") ||
      scope.classId !== (entry.classId ?? "") ||
      scope.sectionId !== (entry.sectionId ?? "") ||
      notes !== (entry.notes ?? "")
    : Boolean(
        title.trim() ||
        notes.trim() ||
        kind !== "holiday" ||
        scope.scope !== "workspace" ||
        scope.sessionId ||
        scope.classId ||
        scope.sectionId ||
        startOn !== initialDate ||
        endOn !== initialDate,
      );

  const handleSave = async () => {
    const candidate = {
      title: title.trim(),
      kind,
      startOn,
      endOn,
      scope: scope.scope,
      sessionId: scope.sessionId || null,
      classId: scope.classId || null,
      sectionId: scope.sectionId || null,
      notes: notes.trim() || null,
    };
    const validation = validateAttendanceDraft(
      academicCalendarEventWriteSchema,
      candidate,
      (message) => translateValidationMessage(message, t),
    );
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormError(
        validation.message ||
          (scopeIncomplete
            ? t("attendance.calendar.scopeIncomplete")
            : t("common.formPleaseFixErrors")),
      );
      if (scopeIncomplete && !validation.fieldErrors.scope) {
        setFieldErrors((current) => ({
          ...current,
          scope: t("attendance.calendar.scopeIncomplete"),
        }));
      }
      return;
    }
    setFieldErrors({});
    setFormError("");
    const saved = await onSave(validation.data!);
    if (saved) {
      onClose();
    } else {
      setFormError(t("attendance.calendar.saveFailed"));
    }
  };

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={entry ? t("attendance.calendar.edit") : t("attendance.calendar.add")}
      subtitle={t("attendance.calendar.formSubtitle")}
      icon={CalendarPlus}
      size="md"
      cancelLabel={t("common.cancel")}
      saveLabel={t("common.save")}
      saving={isPending}
      saveDisabled={isPending}
      error={formError || undefined}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("attendance.calendar.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      onSave={() => void handleSave()}
    >
      <div className="space-y-4 py-1 text-start">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("attendance.calendar.title")}
            id="calendar-event-title"
            required
            error={fieldErrors.title}
          >
            <Input
              id="calendar-event-title"
              name="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={FORM_INPUT}
              maxLength={150}
              disabled={isPending}
            />
          </Field>
          <Field label={t("attendance.calendar.kind")} id="calendar-event-kind" required>
            <FormSelect
              id="calendar-event-kind"
              name="kind"
              value={kind}
              disabled={isPending}
              onChange={(value) =>
                setKind(
                  (ACADEMIC_CALENDAR_EVENT_KINDS as readonly string[]).includes(value)
                    ? (value as AcademicCalendarEventKind)
                    : "holiday",
                )
              }
              options={ACADEMIC_CALENDAR_EVENT_KINDS.map((value) => ({
                value,
                label: t(`attendance.calendar.kinds.${value}` as any),
              }))}
            />
          </Field>
          <Field
            label={t("attendance.calendar.startOn")}
            id="calendar-event-start"
            required
            error={fieldErrors.startOn}
          >
            <DatePicker
              id="calendar-event-start"
              name="startOn"
              value={startOn}
              disabled={isPending}
              onChange={(value) => {
                setStartOn(value);
                if (!endOn || endOn < value) setEndOn(value);
              }}
            />
          </Field>
          <Field
            label={t("attendance.calendar.endOn")}
            id="calendar-event-end"
            required
            error={rangeInvalid ? t("attendance.calendar.rangeInvalid") : fieldErrors.endOn}
          >
            <DatePicker
              id="calendar-event-end"
              name="endOn"
              value={endOn}
              min={startOn || undefined}
              disabled={isPending}
              aria-invalid={rangeInvalid || undefined}
              onChange={setEndOn}
            />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(`attendance.calendar.kindHints.${kind}` as any)}
        </p>
        <CalendarEventScopeFields
          value={scope}
          onChange={(next: any) => {
            setScope(next);
            setFieldErrors((current) => ({ ...current, scope: "" }));
          }}
          disabled={isPending}
          error={fieldErrors.scope}
        />
        <Field label={t("attendance.calendar.notes")} id="calendar-event-notes">
          <Textarea
            id="calendar-event-notes"
            name="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
            rows={3}
            disabled={isPending}
          />
        </Field>
      </div>
    </FormModal>
  );
}
