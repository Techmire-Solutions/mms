import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import React, { useEffect, useRef } from "react";
import { CopyPlus } from "lucide-react";
import type { AppTranslationKey, Session } from "@mms/contracts";
import { Field, FormSelect } from "@mms/fe-core/components/FormPrimitives";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { FormCheckboxCard } from "@mms/ui";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { Alert } from "@mms/ui";
import { Input } from "@mms/ui";
import { FORM_INPUT } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../host/useAcademicTerms";
import { useSessionRolloverActions } from "../hooks/useSessionRollover";
import { addIsoDays } from "@mms/contracts";
import {
  useSessionRolloverForm,
  type RolloverCopyKey,
  type RolloverMode,
} from "../hooks/useSessionRolloverForm";
import { SessionRolloverPromotionFields } from "./SessionRolloverPromotionFields";

const COPY_LABEL: Record<RolloverCopyKey, AppTranslationKey> = {
  fees: "sessions.rollover.copy.fees",
  discounts: "sessions.rollover.copy.discounts",
  scholarships: "sessions.rollover.copy.scholarships",
  workingDays: "sessions.rollover.copy.workingDays",
  staff: "sessions.rollover.copy.staff",
  calendar: "sessions.rollover.copy.calendar",
  schedules: "sessions.rollover.copy.schedules",
};

/**
 * Duplicate a session's structure, or promote its students, into a new draft session.
 * Mount it only while open so each opening starts from fresh state.
 */
export function SessionRolloverModal({
  session,
  open,
  canPromote,
  onClose,
}: {
  session: Session;
  open: boolean;
  canPromote: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const classTerm = terms.class?.singular || t("sessions.classes.fallbackName");
  const classPlural = terms.class?.plural || t("sessions.classes.fallbackName");
  const sectionPlural = terms.section?.plural || t("sessions.sections.name");
  const form = useSessionRolloverForm(session, canPromote ? "promote" : "duplicate");
  const { preview, start, previewError, startError, isPending } = useSessionRolloverActions();

  const id = String(session.id);
  // Latest-request-wins: a preview that resolves after the body changed must not replace the
  // current state (or leak into a reopened wizard). The signature ref mirrors the latest render
  // in an effect — render-phase ref writes are React-Compiler-forbidden.
  const previewRequestRef = useRef(0);
  const bodySignatureRef = useRef(form.bodySignature);
  useEffect(() => {
    bodySignatureRef.current = form.bodySignature;
  }, [form.bodySignature]);
  useEffect(
    () => () => {
      previewRequestRef.current += 1;
    },
    [],
  );
  const runPreview = async () => {
    const requestId = ++previewRequestRef.current;
    const signature = form.bodySignature;
    const rows = await preview(id, form.body);
    if (rows && requestId === previewRequestRef.current && signature === bodySignatureRef.current) {
      form.setPreview(rows);
    }
  };
  const submit = async () => {
    if (await start(id, form.body)) onClose();
  };
  const promote = form.mode === "promote";

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={t("sessions.rollover.title", { session: session.name })}
      icon={CopyPlus}
      size="lg"
      cancelLabel={t("common.cancel")}
      saveLabel={
        promote ? t("sessions.rollover.startPromote") : t("sessions.rollover.startDuplicate")
      }
      saving={isPending}
      error={[
        previewError,
        startError,
        form.isDirty && form.validationError
          ? translateValidationMessage(form.validationError, t)
          : null,
      ].filter((value): value is string => Boolean(value))}
      saveDisabled={isPending || !form.valid || (promote && form.preview === null)}
      isDirty={form.isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("enrollments.ops.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      onSave={() => void submit()}
    >
      <div className="space-y-4 py-1 text-start">
        <Alert
          density="compact"
          description={
            promote
              ? t("sessions.rollover.promoteHint", { class: classTerm })
              : t("sessions.rollover.duplicateHint", {
                  classes: classPlural,
                  sections: sectionPlural,
                })
          }
        />
        <Field id="rollover-mode" label={t("sessions.rollover.mode")} required>
          <FormSelect
            id="rollover-mode"
            name="mode"
            value={form.mode}
            disabled={isPending}
            onChange={(value) => form.setMode(value === "promote" ? "promote" : "duplicate")}
            options={(["duplicate", "promote"] as const satisfies readonly RolloverMode[])
              .filter((mode) => mode === "duplicate" || canPromote)
              .map((mode) => ({ value: mode, label: t(`sessions.rollover.mode.${mode}`) }))}
          />
        </Field>
        <Field id="rollover-name" label={t("sessions.rollover.name")} required>
          <Input
            id="rollover-name"
            name="name"
            className={FORM_INPUT}
            value={form.name}
            maxLength={200}
            disabled={isPending}
            onChange={(event) => form.setName(event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="rollover-start" label={t("sessions.rollover.startDate")} required>
            <DatePicker
              id="rollover-start"
              name="startDate"
              value={form.dates.startDate}
              min={session.endDate ? addIsoDays(session.endDate.slice(0, 10), 1) : undefined}
              disabled={isPending}
              onChange={form.setStartDate}
            />
          </Field>
          <Field
            id="rollover-end"
            label={t("sessions.rollover.endDate")}
            error={
              form.dates.endDate && !form.datesValid
                ? t("sessions.rollover.endBeforeStart")
                : undefined
            }
            required
          >
            <DatePicker
              id="rollover-end"
              name="endDate"
              value={form.dates.endDate}
              min={form.dates.startDate || undefined}
              disabled={isPending}
              onChange={form.setEndDate}
            />
          </Field>
        </div>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">
            {t("sessions.rollover.copyLegend")}
          </legend>
          {(Object.keys(COPY_LABEL) as RolloverCopyKey[]).map((key) => (
            <FormCheckboxCard
              key={key}
              id={`rollover-copy-${key}`}
              name={`copy-${key}`}
              label={t(COPY_LABEL[key])}
              checked={form.copy[key]}
              disabled={isPending}
              onCheckedChange={(checked) => form.toggleCopy(key, checked)}
            />
          ))}
        </fieldset>
        {promote ? (
          <SessionRolloverPromotionFields
            session={session}
            form={form}
            disabled={isPending || !form.valid}
            onPreview={() => void runPreview()}
          />
        ) : null}
      </div>
    </FormModal>
  );
}
