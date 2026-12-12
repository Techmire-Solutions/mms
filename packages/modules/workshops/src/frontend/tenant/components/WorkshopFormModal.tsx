import React from "react";
import type { WorkshopEvent, WorkshopEventCreate, WorkshopPreferences } from "@mms/contracts";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/fe-core/components/FormPrimitives";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { Input } from "@mms/ui";
import { CheckboxField } from "@mms/ui";
import { Textarea } from "@mms/ui";
import { useWorkshopFormController } from "../hooks/useWorkshopFormController";

export interface WorkshopFormModalProps {
  open: boolean;
  onClose: () => void;
  initialData: WorkshopEvent | null;
  copyDraft?: Partial<WorkshopEvent> | null;
  /** Setup defaults for the completion criteria of a new workshop. */
  defaults?: WorkshopPreferences | null;
  onSave: (input: WorkshopEventCreate) => Promise<void>;
}

export function WorkshopFormModal({
  open,
  onClose,
  initialData,
  copyDraft = null,
  defaults = null,
  onSave,
}: WorkshopFormModalProps): React.JSX.Element {
  const { t, values, setField, error, saving, isDirty, handleSubmit } = useWorkshopFormController({
    initialData,
    copyDraft,
    defaults,
    onSave,
    onClose,
  });

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={initialData ? t("workshops.edit") : t("workshops.create")}
      error={error ?? undefined}
      saving={saving}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("workshops.form.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      onSave={handleSubmit}
    >
      <div className="space-y-4 py-2">
        <Field id="workshop-title" label={t("workshops.title")} required>
          <Input
            id="workshop-title"
            name="title"
            value={values.title}
            onChange={(e) => setField("title", e.target.value)}
            placeholder={t("workshops.titlePlaceholder")}
          />
        </Field>

        <Field id="workshop-description" label={t("workshops.description")}>
          <Textarea
            id="workshop-description"
            name="description"
            rows={3}
            value={values.description}
            onChange={(e) => setField("description", e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="workshop-start-date" label={t("workshops.startDate")}>
            <DatePicker
              id="workshop-start-date"
              name="startDate"
              value={values.startDate}
              onChange={(v) => setField("startDate", v ?? "")}
            />
          </Field>
          <Field id="workshop-end-date" label={t("workshops.endDate")}>
            <DatePicker
              id="workshop-end-date"
              name="endDate"
              value={values.endDate}
              onChange={(v) => setField("endDate", v ?? "")}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field id="workshop-deadline" label={t("workshops.registrationDeadline")}>
            <DatePicker
              id="workshop-deadline"
              name="registrationDeadline"
              value={values.registrationDeadline}
              onChange={(v) => setField("registrationDeadline", v ?? "")}
            />
          </Field>
          <Field id="workshop-capacity" label={t("workshops.capacity")}>
            <Input
              id="workshop-capacity"
              name="capacity"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={values.capacity}
              onChange={(e) => setField("capacity", e.target.value)}
              placeholder={t("workshops.unlimited")}
            />
          </Field>
          <Field id="workshop-fee" label={t("workshops.fee")}>
            <Input
              id="workshop-fee"
              name="fee"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={values.fee}
              onChange={(e) => setField("fee", e.target.value)}
              placeholder={t("workshops.free")}
            />
          </Field>
        </div>
        <CheckboxField
          id="workshop-waitlist-enabled"
          name="waitlistEnabled"
          checked={values.waitlistEnabled}
          onCheckedChange={(checked) => setField("waitlistEnabled", checked)}
          disabled={!values.capacity.trim()}
          label={t("workshops.waitlist.enabled")}
          description={t("workshops.waitlist.hint")}
        />
        <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium text-foreground">
            {t("workshops.completionCriteria")}
          </legend>
          <Field id="workshop-min-attendance" label={t("workshops.minAttendancePct")}>
            <Input
              id="workshop-min-attendance"
              name="minAttendancePct"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              value={values.minAttendancePct}
              onChange={(e) => setField("minAttendancePct", e.target.value)}
              placeholder={t("workshops.criterionNotUsed")}
            />
          </Field>
          <Field id="workshop-min-score" label={t("workshops.minScorePct")}>
            <Input
              id="workshop-min-score"
              name="minScorePct"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              value={values.minScorePct}
              onChange={(e) => setField("minScorePct", e.target.value)}
              placeholder={t("workshops.criterionNotUsed")}
            />
          </Field>
        </fieldset>
      </div>
    </FormModal>
  );
}
