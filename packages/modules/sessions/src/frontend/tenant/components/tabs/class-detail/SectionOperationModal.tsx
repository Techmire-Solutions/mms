import { translateApiMessage } from "@mms/fe-core/forms/translateValidationMessage";
import React, { useState } from "react";
import { Combine, Split, XCircle, type LucideIcon } from "lucide-react";
import {
  enrollmentHoldsSeat,
  sectionCloseBodySchema,
  sectionMergeBodySchema,
  sectionSplitBodySchema,
  type AppTranslationKey,
  type SectionCloseBody,
  type SectionMergeBody,
  type SectionSplitBody,
  type SessionClassSection,
} from "@mms/contracts";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { Field, FormSelect } from "@mms/fe-core/components/FormPrimitives";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { FormCheckboxCard } from "@mms/ui";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { Alert } from "@mms/ui";
import { Input } from "@mms/ui";
import { Textarea } from "@mms/ui";
import { FORM_INPUT } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../../../host/useAcademicTerms";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { useWorkspaceToday } from "../../../host/useWorkspaceToday";
import { useEnrollmentsCollection, useEnrollmentsQuery } from "../../../host/enrollmentsCollection";
import { useDirtySnapshot } from "@mms/fe-core/forms/useDirtySnapshot";
import { EmptyState } from "@mms/ui";

export type SectionOperationKind = "merge" | "split" | "close";

const KINDS: Record<
  SectionOperationKind,
  {
    title: AppTranslationKey;
    callout: AppTranslationKey;
    save: AppTranslationKey;
    icon: LucideIcon;
  }
> = {
  merge: {
    title: "sessions.sections.ops.mergeTitle",
    callout: "sessions.sections.ops.mergeHint",
    save: "sessions.sections.ops.merge",
    icon: Combine,
  },
  split: {
    title: "sessions.sections.ops.splitTitle",
    callout: "sessions.sections.ops.splitHint",
    save: "sessions.sections.ops.splitAction",
    icon: Split,
  },
  close: {
    title: "sessions.sections.ops.closeTitle",
    callout: "sessions.sections.ops.closeHint",
    save: "sessions.sections.ops.close",
    icon: XCircle,
  },
};

export interface SectionOperationModalProps {
  kind: SectionOperationKind | null;
  classId: string;
  section: SessionClassSection;
  /** Other active, saved sections of the class (merge targets). */
  siblings: SessionClassSection[];
  isPending: boolean;
  onDismiss: () => void;
  onMerge: (body: SectionMergeBody) => Promise<boolean>;
  onSplit: (body: SectionSplitBody) => Promise<boolean>;
  onCloseSection: (body: SectionCloseBody) => Promise<boolean>;
}

/** Dated, reasoned structural change of one section: merge into another, split off students, close. */
export function SectionOperationModal(props: SectionOperationModalProps): React.JSX.Element {
  const { kind, classId, section, siblings, isPending, onDismiss } = props;
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const sectionTerm = terms.section?.singular || t("sessions.sections.name");
  const classTerm = terms.class?.singular || t("sessions.classes.fallbackName");
  const today = useWorkspaceToday();
  const config = KINDS[kind ?? "merge"];
  const rosterQuery = useEnrollmentsQuery({ enabled: kind === "split", classId });
  const rosterLoading = Boolean(rosterQuery?.isLoading);
  const roster = useEnrollmentsCollection({ enabled: kind === "split", classId }).filter(
    (enrollment: any) =>
      enrollment.sectionId === section.id && enrollmentHoldsSeat(enrollment.status),
  );
  const [targetId, setTargetId] = useState("");
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState("30");
  const [chosen, setChosen] = useState<string[]>([]);
  const [day, setDay] = useState(today);
  const [reason, setReason] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Fresh operation draft whenever the operation, section or day changes (render-phase reset).
  const operationKey = `${kind}|${section.id}|${today}`;
  const [prevOperationKey, setPrevOperationKey] = useState(operationKey);
  if (prevOperationKey !== operationKey) {
    setPrevOperationKey(operationKey);
    if (kind) {
      setTargetId("");
      setName("");
      setCapacity("30");
      setChosen([]);
      setDay(today);
      setReason("");
      setAttempted(false);
    }
  }

  const reasonValid = reason.trim().length >= 3;
  const occupied = (section.enrolled ?? 0) > 0;
  const capacityNumber = Number(capacity);
  const { isDirty } = useDirtySnapshot(
    { targetId, name, capacity, chosen, day, reason },
    `${kind}|${section.id}|${today}`,
  );

  const submit = async () => {
    setAttempted(true);
    setServerError(null);
    const firstInvalid =
      kind === "merge" && !targetId
        ? `${classId}-merge-target`
        : kind === "split" && !name.trim()
          ? `${classId}-split-name`
          : !reasonValid
            ? `${classId}-section-op-reason`
            : null;
    if (firstInvalid) scrollAndFocusFirstError([firstInvalid]);
    const common = { effectiveOn: day, reason: reason.trim() };
    try {
      const saved =
        kind === "merge"
          ? (() => {
              const parsed = sectionMergeBodySchema.safeParse({
                ...common,
                targetSectionId: targetId,
              });
              if (!parsed.success) return null;
              return props.onMerge(parsed.data);
            })()
          : kind === "split"
            ? (() => {
                const parsed = sectionSplitBodySchema.safeParse({
                  ...common,
                  name: name.trim(),
                  capacity: capacityNumber,
                  enrollmentIds: chosen,
                });
                if (!parsed.success) return null;
                return props.onSplit(parsed.data);
              })()
            : (() => {
                const parsed = sectionCloseBodySchema.safeParse(common);
                if (!parsed.success) return null;
                return props.onCloseSection(parsed.data);
              })();
      if (saved === null) {
        setServerError(t("common.formPleaseFixErrors"));
        return;
      }
      const resolved = await saved;
      if (resolved) {
        onDismiss();
      } else {
        setServerError(t("sessions.staff.failed"));
      }
    } catch (error) {
      setServerError(
        mapApiFormError(error, (message) => translateApiMessage(message, t)).message ??
          t("sessions.staff.failed"),
      );
    }
  };

  return (
    <FormModal
      open={kind !== null}
      onClose={onDismiss}
      title={t(config.title, { section: section.name, term: sectionTerm })}
      icon={config.icon}
      size="md"
      cancelLabel={t("common.cancel")}
      saveLabel={t(config.save)}
      saving={isPending}
      saveDisabled={isPending || (kind === "close" && occupied)}
      isDirty={isDirty}
      error={serverError ?? undefined}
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
            kind === "close" && occupied
              ? t("sessions.sections.ops.closeOccupied", {
                  count: section.enrolled ?? 0,
                  term: sectionTerm,
                })
              : `${t(config.callout, { section: sectionTerm, class: classTerm })} ${t("sessions.sections.ops.appliesImmediately")}.`
          }
        />
        {kind === "merge" ? (
          <Field
            id={`${classId}-merge-target`}
            label={t("sessions.sections.ops.target")}
            required
            error={attempted && !targetId ? t("common.formPleaseFixErrors") : undefined}
          >
            <FormSelect
              id={`${classId}-merge-target`}
              name="targetSectionId"
              value={targetId}
              placeholder={t("common.selectPlaceholder")}
              disabled={isPending}
              onChange={(value) => {
                setTargetId(value);
                setServerError(null);
              }}
              options={siblings.map((row: any) => ({
                value: row.id,
                label: `${row.name} (${row.enrolled ?? 0}/${row.capacity ?? 0})`,
              }))}
            />
          </Field>
        ) : null}
        {kind === "split" ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id={`${classId}-split-name`}
                label={t("sessions.sections.name")}
                required
                error={attempted && !name.trim() ? t("common.formPleaseFixErrors") : undefined}
              >
                <Input
                  id={`${classId}-split-name`}
                  className={FORM_INPUT}
                  value={name}
                  maxLength={50}
                  disabled={isPending}
                  onChange={(event) => {
                    setName(event.target.value);
                    setServerError(null);
                  }}
                />
              </Field>
              <Field
                id={`${classId}-split-capacity`}
                label={t("sessions.sections.capacity")}
                required
                error={
                  attempted && capacityNumber < chosen.length
                    ? t("common.formPleaseFixErrors")
                    : undefined
                }
              >
                <Input
                  id={`${classId}-split-capacity`}
                  className={FORM_INPUT}
                  inputMode="numeric"
                  value={capacity}
                  disabled={isPending}
                  onChange={(event) => {
                    setCapacity(event.target.value.replace(/[^0-9]/g, ""));
                    setServerError(null);
                  }}
                />
              </Field>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">
                {t("sessions.sections.ops.students")}
              </legend>
              {attempted && chosen.length === 0 ? (
                <p role="alert" className="text-xs text-destructive">
                  {t("common.formPleaseFixErrors")}
                </p>
              ) : null}
              {rosterLoading ? (
                <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                  {t("common.loading")}
                </p>
              ) : roster.length === 0 ? (
                <EmptyState title={t("enrollments.wizard.noStudents")} compact variant="dashed" />
              ) : null}
              {roster.map((enrollment: any) => (
                <FormCheckboxCard
                  key={enrollment.id}
                  id={`split-${enrollment.id}`}
                  name="enrollmentIds"
                  label={enrollment.studentName || enrollment.studentId}
                  checked={chosen.includes(enrollment.id)}
                  disabled={isPending}
                  onCheckedChange={(checked) => {
                    setServerError(null);
                    setChosen((current) =>
                      checked
                        ? [...current, enrollment.id]
                        : current.filter((id: any) => id !== enrollment.id),
                    );
                  }}
                />
              ))}
            </fieldset>
          </>
        ) : null}
        <Field id={`${classId}-section-op-date`} label={t("enrollments.ops.effectiveOn")} required>
          <DatePicker
            id={`${classId}-section-op-date`}
            name="effectiveOn"
            value={day}
            max={today}
            disabled={isPending}
            onChange={(value) => {
              setDay(value);
              setServerError(null);
            }}
          />
        </Field>
        <Field
          id={`${classId}-section-op-reason`}
          label={t("enrollments.ops.reason")}
          hint={t("enrollments.ops.reasonHint")}
          error={attempted && !reasonValid ? t("enrollments.ops.reasonRequired") : undefined}
          required
        >
          <Textarea
            id={`${classId}-section-op-reason`}
            name="reason"
            className={FORM_INPUT}
            rows={3}
            maxLength={500}
            value={reason}
            disabled={isPending}
            onChange={(event) => {
              setReason(event.target.value);
              setServerError(null);
            }}
          />
        </Field>
      </div>
    </FormModal>
  );
}
