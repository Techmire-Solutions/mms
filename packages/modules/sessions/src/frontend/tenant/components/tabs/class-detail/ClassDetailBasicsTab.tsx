import React from "react";
import { ShieldCheck } from "lucide-react";
import { Input, FORM_INPUT_ERROR } from "@mms/ui";
import { DisclosureSection } from "@mms/ui/app/DisclosureSection";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/ui/app/FormField";
import { useTranslation } from "@mms/fe-core/i18n";
import { SESSIONS_MODULE_MANIFEST } from "@mms/contracts";
import { AcademicCatalogSelect } from "../../../../components/AcademicCatalogSelect.js";
import { useModulePermissions } from "../../../host/usePermissions";
import type { Class } from "../../../lib/sessionsData";
import { useSessionStructureLock } from "../sessionStructureLock";
import { formatClassAdmissionSummary } from "./classAdmissionSummary";

export interface ClassDetailBasicsTabProps {
  classDraft: Class;
  isEdit?: boolean;
  admissionOpen?: boolean;
  onAdmissionOpenChange?: (open: boolean) => void;
  updateDraft: <K extends keyof Class>(field: K, value: Class[K]) => void;
  errors: Record<string, string>;
}

function parseNonNegativeInt(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, "");
  return digits ? parseInt(digits, 10) || 0 : 0;
}

export function ClassDetailBasicsTab({
  classDraft,
  isEdit = false,
  admissionOpen = false,
  onAdmissionOpenChange,
  updateDraft,
  errors,
}: ClassDetailBasicsTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const { canEditSetup } = useModulePermissions(SESSIONS_MODULE_MANIFEST);
  const lock = useSessionStructureLock();
  const eligibilityLocked = lock.locked && lock.savedClassIds.has(classDraft.id);

  const sectionCapacityTotal = (classDraft.sections ?? []).reduce(
    (sum, section) => sum + (section.capacity ?? 0),
    0,
  );
  const hasSections = (classDraft.sections?.length ?? 0) > 0;
  const hasAdmissionError = Boolean(errors.minAge || errors.maxAge || errors.maxStudents);
  const admissionSummary = formatClassAdmissionSummary(classDraft, t);

  return (
    <div className="space-y-4 text-start">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field id="class-name" label={t("sessions.classes.form.name")} required error={errors.name}>
          <Input
            id="class-name"
            name="name"
            value={classDraft.name}
            onChange={(e) => updateDraft("name", e.target.value)}
            placeholder={t("sessions.classes.form.namePlaceholder")}
            aria-invalid={Boolean(errors.name)}
            className={errors.name ? FORM_INPUT_ERROR : undefined}
          />
        </Field>

        <Field id="class-gender" label={t("sessions.classes.detail.genderGroup")}>
          <FormSelect
            id="class-gender"
            name="gender"
            disabled={eligibilityLocked}
            value={classDraft.gender}
            onChange={(val) => updateDraft("gender", val as "male" | "female" | "mixed")}
            options={[
              { value: "mixed", label: t("sessions.classes.detail.gender.mixed") },
              { value: "male", label: t("sessions.classes.detail.gender.male") },
              { value: "female", label: t("sessions.classes.detail.gender.female") },
            ]}
            className="w-full"
          />
        </Field>

        <Field
          id="class-program"
          label={t("sessions.form.program")}
          hint={t("sessions.classes.form.programHint")}
        >
          <AcademicCatalogSelect
            kind="programs"
            id="class-program"
            name="programId"
            value={classDraft.programId ?? ""}
            onChange={(programId: string) => updateDraft("programId", programId)}
            canCreate={canEditSetup}
            allowNone
          />
        </Field>

        <Field id="class-room" label={t("sessions.classes.detail.classroom")}>
          <Input
            id="class-room"
            value={classDraft.room || ""}
            onChange={(e) => updateDraft("room", e.target.value)}
            placeholder={t("sessions.classes.form.roomPlaceholder")}
          />
        </Field>

        {isEdit ? (
          <Field id="class-status" label={t("common.status")}>
            <FormSelect
              id="class-status"
              name="status"
              value={classDraft.status}
              onChange={(val) => updateDraft("status", val as "active" | "inactive")}
              options={[
                { value: "active", label: t("sessions.status.active") },
                { value: "inactive", label: t("sessions.classes.detail.status.inactive") },
              ]}
              className="w-full"
            />
          </Field>
        ) : null}
      </div>

      <DisclosureSection
        id="class-admission-rules-section"
        icon={ShieldCheck}
        title={t("sessions.classes.form.admissionRules")}
        summary={admissionSummary}
        open={admissionOpen}
        onOpenChange={onAdmissionOpenChange}
        hasError={hasAdmissionError}
        errorLabel={t("sessions.form.sectionHasErrors")}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field id="class-min-age" label={t("sessions.classes.form.minAge")} error={errors.minAge}>
            <Input
              id="class-min-age"
              name="minAge"
              disabled={eligibilityLocked}
              type="text"
              inputMode="numeric"
              placeholder={t("sessions.classes.form.noLimit")}
              value={(classDraft.minAge ?? 0) === 0 ? "" : String(classDraft.minAge)}
              onChange={(e) => updateDraft("minAge", parseNonNegativeInt(e.target.value))}
            />
          </Field>

          <Field id="class-max-age" label={t("sessions.classes.form.maxAge")} error={errors.maxAge}>
            <Input
              id="class-max-age"
              name="maxAge"
              disabled={eligibilityLocked}
              type="text"
              inputMode="numeric"
              placeholder={t("sessions.classes.form.noLimit")}
              aria-invalid={Boolean(errors.maxAge)}
              value={(classDraft.maxAge ?? 0) === 0 ? "" : String(classDraft.maxAge)}
              onChange={(e) => updateDraft("maxAge", parseNonNegativeInt(e.target.value))}
              className={errors.maxAge ? FORM_INPUT_ERROR : undefined}
            />
          </Field>

          <Field id="class-calc-date" label={t("sessions.classes.detail.ageCalculationDate")}>
            <DatePicker
              id="class-calc-date"
              name="ageCalculationDate"
              value={classDraft.ageCalculationDate}
              onChange={(value) => updateDraft("ageCalculationDate", value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field
            id="class-capacity"
            label={t("sessions.classes.form.capacity")}
            hint={
              hasSections
                ? t("sessions.classes.form.sectionsTotalHint", { total: sectionCapacityTotal })
                : undefined
            }
            error={errors.maxStudents}
          >
            <Input
              id="class-capacity"
              name="maxStudents"
              type="text"
              inputMode="numeric"
              placeholder={t("sessions.classes.form.noLimit")}
              aria-invalid={Boolean(errors.maxStudents)}
              value={(classDraft.maxStudents ?? 0) === 0 ? "" : String(classDraft.maxStudents)}
              onChange={(e) => updateDraft("maxStudents", parseNonNegativeInt(e.target.value))}
              className={errors.maxStudents ? FORM_INPUT_ERROR : undefined}
            />
          </Field>

          <Field id="class-deadline" label={t("sessions.classes.detail.enrollmentDeadline")}>
            <DatePicker
              id="class-deadline"
              name="enrollmentDeadline"
              value={classDraft.enrollmentDeadline}
              onChange={(value) => updateDraft("enrollmentDeadline", value)}
            />
          </Field>

          <Field id="class-drop-deadline" label={t("sessions.classes.detail.dropDeadline")}>
            <DatePicker
              id="class-drop-deadline"
              name="dropDeadline"
              value={classDraft.dropDeadline}
              onChange={(value) => updateDraft("dropDeadline", value)}
            />
          </Field>
        </div>
      </DisclosureSection>
    </div>
  );
}
