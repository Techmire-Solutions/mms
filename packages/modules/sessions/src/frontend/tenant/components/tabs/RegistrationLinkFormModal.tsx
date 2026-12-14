import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import React, { useState } from "react";
import { Link2 } from "lucide-react";
import type { RegistrationLink, RegistrationLinkWrite, Session } from "@mms/contracts";
import { registrationLinkWriteSchema } from "@mms/contracts";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { FORM_INPUT } from "@mms/ui";
import { Input } from "@mms/ui";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { ToggleRow } from "@mms/ui";
import { FormCheckboxCard } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { useAcademicTerms } from "../../host/useAcademicTerms";
import { useGlobalSettings } from "../../host/useGlobalSettings";
import { dateInTimeZone, endOfDayInstant, startOfDayInstant } from "@mms/fe-core/lib/zonedDay";

export interface RegistrationLinkFormModalProps {
  open: boolean;
  session: Session;
  entry: RegistrationLink | null;
  isPending: boolean;
  onClose: () => void;
  onSave: (body: RegistrationLinkWrite) => Promise<boolean>;
  serverError?: string | null;
}

/** Create/edit a public registration link for a session. */
export function RegistrationLinkFormModal({
  open,
  session,
  entry,
  isPending,
  onClose,
  onSave,
  serverError,
}: RegistrationLinkFormModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const { timezone } = useGlobalSettings();
  const [title, setTitle] = useState("");
  const [opensOn, setOpensOn] = useState("");
  const [closesOn, setClosesOn] = useState("");
  const [maxSubmissions, setMaxSubmissions] = useState("");
  const [requiresReview, setRequiresReview] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Reset the form from the edited link on every (re)open — render-phase reset, no effect.
  const [prevForm, setPrevForm] = useState<{
    open: boolean;
    entry: RegistrationLink | null;
  } | null>(null);
  if (!prevForm || prevForm.open !== open || prevForm.entry !== entry) {
    setPrevForm({ open, entry });
    if (open) {
      const nextTitle = entry?.title ?? "";
      const nextOpens = entry?.opensAt ? dateInTimeZone(entry.opensAt, timezone) : "";
      const nextCloses = entry?.closesAt ? dateInTimeZone(entry.closesAt, timezone) : "";
      const nextCap = entry?.maxSubmissions ? String(entry.maxSubmissions) : "";
      const nextReview = entry?.requiresReview ?? true;
      const nextActive = entry?.isActive ?? true;
      const nextClasses = entry?.classIds ?? [];
      setTitle(nextTitle);
      setOpensOn(nextOpens);
      setClosesOn(nextCloses);
      setMaxSubmissions(nextCap);
      setRequiresReview(nextReview);
      setIsActive(nextActive);
      setClassIds(nextClasses);
      setLocalError(null);
      setBaseline(
        JSON.stringify({
          title: nextTitle,
          opensOn: nextOpens,
          closesOn: nextCloses,
          maxSubmissions: nextCap,
          requiresReview: nextReview,
          isActive: nextActive,
          classIds: nextClasses,
        }),
      );
    }
  }

  const snapshot = JSON.stringify({
    title,
    opensOn,
    closesOn,
    maxSubmissions,
    requiresReview,
    isActive,
    classIds,
  });
  const isDirty = baseline !== null && snapshot !== baseline;
  const displayedError = localError ?? (isDirty ? null : serverError);
  const cap = maxSubmissions.trim() ? Number(maxSubmissions) : null;
  const capInvalid = cap !== null && (!Number.isInteger(cap) || cap < 1);
  const windowInvalid = Boolean(opensOn && closesOn && closesOn < opensOn);
  const toggleClass = (classId: string, checked: boolean) => {
    setLocalError(null);
    setClassIds((current) =>
      checked ? [...current, classId] : current.filter((id: any) => id !== classId),
    );
  };

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={entry ? t("sessions.registration.edit") : t("sessions.registration.add")}
      subtitle={t("sessions.registration.formSubtitle")}
      icon={Link2}
      size="md"
      cancelLabel={t("common.cancel")}
      saveLabel={t("common.save")}
      saving={isPending}
      saveDisabled={isPending || capInvalid || windowInvalid || (Boolean(entry) && !isDirty)}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("sessions.registration.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      error={displayedError ?? undefined}
      onSave={() =>
        void (async () => {
          setLocalError(null);
          const payload: RegistrationLinkWrite = {
            title: title.trim() || null,
            isActive,
            requiresReview,
            maxSubmissions: cap,
            classIds,
            opensAt: startOfDayInstant(opensOn, timezone),
            closesAt: endOfDayInstant(closesOn, timezone),
          };
          const parsed = registrationLinkWriteSchema.safeParse(payload);
          if (!parsed.success) {
            setLocalError(translateValidationMessage(parsed.error.issues[0]?.message, t));
            return;
          }
          try {
            const saved = await onSave(parsed.data);
            if (saved) onClose();
          } catch (error) {
            setLocalError(mapApiFormError(error).message ?? t("common.formPleaseFixErrors"));
          }
        })()
      }
    >
      <div className="space-y-4 py-1 text-start">
        <Field
          id="reg-link-title"
          label={t("sessions.registration.title")}
          hint={t("sessions.registration.titleHint")}
        >
          <Input
            id="reg-link-title"
            name="title"
            className={FORM_INPUT}
            value={title}
            maxLength={150}
            placeholder={session.name}
            disabled={isPending}
            onChange={(event) => {
              setTitle(event.target.value);
              setLocalError(null);
            }}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="reg-link-opens" label={t("sessions.registration.opensOn")}>
            <DatePicker
              id="reg-link-opens"
              name="opensOn"
              value={opensOn}
              disabled={isPending}
              onChange={(value) => {
                setOpensOn(value);
                setLocalError(null);
              }}
            />
          </Field>
          <Field
            id="reg-link-closes"
            label={t("sessions.registration.closesOn")}
            error={windowInvalid ? t("sessions.registration.windowInvalid") : undefined}
          >
            <DatePicker
              id="reg-link-closes"
              name="closesOn"
              value={closesOn}
              min={opensOn || undefined}
              disabled={isPending}
              onChange={(value) => {
                setClosesOn(value);
                setLocalError(null);
              }}
            />
          </Field>
          <Field
            id="reg-link-cap"
            label={t("sessions.registration.maxSubmissions")}
            error={capInvalid ? t("sessions.registration.capInvalid") : undefined}
          >
            <Input
              id="reg-link-cap"
              name="maxSubmissions"
              inputMode="numeric"
              className={FORM_INPUT}
              value={maxSubmissions}
              disabled={isPending}
              onChange={(event) => {
                setMaxSubmissions(event.target.value.replace(/[^0-9]/g, ""));
                setLocalError(null);
              }}
            />
          </Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">
            {t("sessions.registration.classes", { classes: terms.class.plural })}
          </legend>
          <p className="text-xs text-muted-foreground">
            {t("sessions.registration.classesHint", { class: terms.class.singular })}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {session.classes.map((cls) => (
              <FormCheckboxCard
                key={cls.id}
                id={`reg-link-class-${cls.id}`}
                name="classIds"
                label={cls.name}
                checked={classIds.includes(cls.id)}
                disabled={isPending}
                onCheckedChange={(checked) => toggleClass(cls.id, checked)}
              />
            ))}
          </div>
        </fieldset>
        <ToggleRow
          label={t("sessions.registration.requiresReview")}
          description={t("sessions.registration.requiresReviewHint")}
          value={requiresReview}
          onChange={(value) => {
            setRequiresReview(value);
            setLocalError(null);
          }}
        />
        <ToggleRow
          label={t("sessions.registration.active")}
          description={t("sessions.registration.activeHint")}
          value={isActive}
          onChange={(value) => {
            setIsActive(value);
            setLocalError(null);
          }}
        />
      </div>
    </FormModal>
  );
}
