import React, { useState } from "react";
import {
  formatFacultyDisplayName,
  SECTION_STAFF_ROLES,
  sectionStaffAssignBodySchema,
  type FacultyMember,
  type SectionStaffAssignment,
  type SectionStaffRole,
} from "@mms/contracts";
import { Button } from "@mms/ui";
import { DatePicker } from "@mms/fe-core/components/DatePicker";
import { Field, FormSelect } from "@mms/fe-core/components/FormPrimitives";
import { Input } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { AcademicCatalogSelect } from "../../../components/AcademicCatalogSelect.js";
import { notify } from "@mms/fe-core/notify";
import { Alert } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { useAcademicTerms } from "../../host/useAcademicTerms";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { useWorkspaceToday } from "../../host/useWorkspaceToday";
import { useSectionStaff, useSectionStaffMutations } from "../../hooks/useSectionStaff";
import { SectionAssignmentRow } from "./SectionAssignmentRow";

export interface SectionStaffPanelProps {
  sectionId: string;
  allFaculty: FacultyMember[];
}

/** Assign / change section teachers and assistants from a date; lists current staff and history. */
export function SectionStaffPanel({
  sectionId,
  allFaculty,
}: SectionStaffPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const terms = useAcademicTerms();
  const sectionTerm = terms.section?.singular || t("sessions.sections.name");
  const roleLabel = (value: string) =>
    value === "class_teacher"
      ? t("sessions.staff.role.class_teacher", {
          class: terms.class?.singular || t("sessions.classes.fallbackName"),
        })
      : t(`sessions.staff.role.${value as Exclude<SectionStaffRole, "class_teacher">}`);
  const today = useWorkspaceToday();
  const staff = useSectionStaff(sectionId);
  const { assign, end } = useSectionStaffMutations(sectionId);
  const [facultyId, setFacultyId] = useState("");
  const [role, setRole] = useState<SectionStaffRole>("class_teacher");
  const [subjectId, setSubjectId] = useState("");
  const [startOn, setStartOn] = useState(today);
  const [reason, setReason] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const rows: SectionStaffAssignment[] = staff.data ?? [];
  const current = rows.filter((row: any) => row.endOn === null);
  const history = rows.filter((row: any) => row.endOn !== null);

  const submit = async () => {
    setAttempted(true);
    setFormError(null);
    const firstInvalid = !facultyId
      ? "staff-faculty"
      : role === "subject_teacher" && !subjectId
        ? "staff-subject"
        : !startOn
          ? "staff-start"
          : null;
    if (firstInvalid) scrollAndFocusFirstError([firstInvalid]);
    // Shared write schema for the structural checks; the subject_teacher business rule stays
    // inline because the schema treats `subjectId` as nullish for any role.
    const parsed = sectionStaffAssignBodySchema.safeParse({
      facultyId,
      role,
      subjectId: role === "class_teacher" ? null : subjectId || null,
      startOn,
      reason: reason.trim() || null,
    });
    if (!parsed.success || (role === "subject_teacher" && !subjectId)) {
      setFormError(t("common.formPleaseFixErrors"));
      return;
    }
    const duplicate = current.some(
      (row: any) =>
        row.facultyId === facultyId &&
        row.role === role &&
        (role !== "subject_teacher" || row.subjectId === (subjectId || null)),
    );
    if (duplicate) {
      setFormError(t("sessions.staff.duplicate", { term: sectionTerm }));
      return;
    }
    try {
      await assign.mutateAsync(parsed.data);
      notify.success(t("sessions.staff.assigned"));
      setFacultyId("");
      setReason("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t("sessions.staff.failed"));
      notify.error(t("sessions.staff.failed"), {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const endAssignment = async (assignmentId: string, endOn: string) => {
    try {
      await end.mutateAsync({ assignmentId, endOn });
      notify.success(t("sessions.staff.ended"));
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t("sessions.staff.failed"));
      notify.error(t("sessions.staff.failed"), {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-5 text-start">
      <p className="text-sm text-muted-foreground text-pretty">{t("sessions.staff.changeHint")}</p>
      {formError ? <Alert role="alert" density="compact" description={formError} /> : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          id="staff-faculty"
          label={t("sessions.staff.faculty")}
          required
          error={attempted && !facultyId ? t("common.formPleaseFixErrors") : undefined}
        >
          <FormSelect
            id="staff-faculty"
            value={facultyId}
            onChange={(value) => {
              setFacultyId(value);
              setFormError(null);
            }}
            placeholder={t("sessions.staff.faculty")}
            options={allFaculty.map((member) => ({
              value: String(member.id),
              label: formatFacultyDisplayName(member),
            }))}
          />
        </Field>
        <Field id="staff-role" label={t("sessions.staff.role")} required>
          <FormSelect
            id="staff-role"
            value={role}
            onChange={(value) => {
              setRole(value as SectionStaffRole);
              setFormError(null);
            }}
            options={SECTION_STAFF_ROLES.map((value) => ({
              value,
              label: roleLabel(value),
            }))}
          />
        </Field>
        {role !== "class_teacher" ? (
          <Field
            id="staff-subject"
            label={t("sessions.staff.subject")}
            required={role === "subject_teacher"}
            error={
              attempted && role === "subject_teacher" && !subjectId
                ? t("common.formPleaseFixErrors")
                : undefined
            }
          >
            <AcademicCatalogSelect
              kind="subjects"
              id="staff-subject"
              value={subjectId}
              onChange={(id: any) => {
                setSubjectId(id);
                setFormError(null);
              }}
              allowNone={role === "assistant"}
            />
          </Field>
        ) : null}
        <Field
          id="staff-start"
          label={t("sessions.staff.startOn")}
          required
          error={attempted && !startOn ? t("common.formPleaseFixErrors") : undefined}
        >
          <DatePicker
            id="staff-start"
            value={startOn}
            onChange={(value) => {
              setStartOn(value);
              setFormError(null);
            }}
            required
          />
        </Field>
        <Field id="staff-reason" label={t("sessions.staff.reason")}>
          <Input
            id="staff-reason"
            value={reason}
            maxLength={500}
            onChange={(e) => {
              setReason(e.target.value);
              setFormError(null);
            }}
          />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          className="min-h-11"
          disabled={assign.isPending}
          onClick={() => void submit()}
        >
          {t("sessions.staff.assign")}
        </Button>
      </div>

      <section aria-labelledby="staff-current" className="space-y-2">
        <h3 id="staff-current" className="text-sm font-semibold">
          {t("sessions.staff.current")}
        </h3>
        {staff.isLoading ? (
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
            {t("common.loading")}
          </p>
        ) : current.length === 0 ? (
          <EmptyState title={t("sessions.staff.noStaff")} compact variant="dashed" />
        ) : (
          current.map((row: any) => (
            <SectionAssignmentRow
              key={row.id}
              roleLabel={roleLabel}
              assignment={row}
              pending={end.isPending}
              onEnd={(endOn) => void endAssignment(row.id, endOn)}
            />
          ))
        )}
      </section>
      {history.length > 0 ? (
        <section aria-labelledby="staff-history" className="space-y-2">
          <h3 id="staff-history" className="text-sm font-semibold">
            {t("sessions.staff.history")}
          </h3>
          {history.map((row: any) => (
            <SectionAssignmentRow key={row.id} assignment={row} roleLabel={roleLabel} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
