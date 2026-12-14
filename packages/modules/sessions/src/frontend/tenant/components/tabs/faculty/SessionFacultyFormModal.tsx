import React, { useState } from "react";
import { useDirtySnapshot } from "@mms/fe-core/forms/useDirtySnapshot";
import { UserCheck } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/ui/app/FormField";
import { Input } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { scrollAndFocusFirstError } from "@mms/fe-core/forms/formAutoScroll";
import { formatFacultyDisplayName, type FacultyMember } from "@mms/contracts";
import type { SessionFaculty } from "../../../lib/sessionsData";
import { COMMON_FACULTY_ROLES } from "./facultyManagementShared";

interface SessionFacultyFormModalProps {
  open: boolean;
  onClose: () => void;
  editingFaculty: SessionFaculty | null;
  saving: boolean;
  saveError?: string | null;
  facultyId: string;
  onFacultyIdChange: (id: string) => void;
  role: string;
  onRoleChange: (role: string) => void;
  customRole: string;
  onCustomRoleChange: (val: string) => void;
  status: "active" | "inactive";
  onStatusChange: (status: "active" | "inactive") => void;
  allFaculty: FacultyMember[];
  /** Faculty list for the select is still loading. */
  facultyLoading?: boolean;
  onSave: () => Promise<void> | void;
}

export function SessionFacultyFormModal({
  open,
  onClose,
  editingFaculty,
  saving,
  saveError,
  facultyId,
  onFacultyIdChange,
  role,
  onRoleChange,
  customRole,
  onCustomRoleChange,
  status,
  onStatusChange,
  allFaculty,
  facultyLoading = false,
  onSave,
}: SessionFacultyFormModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const [attempted, setAttempted] = useState(false);
  const openKey = `${open}|${editingFaculty?.id ?? "new"}`;
  const [prevOpenKey, setPrevOpenKey] = useState(openKey);
  if (prevOpenKey !== openKey) {
    setPrevOpenKey(openKey);
    if (open) setAttempted(false);
  }
  const facultyInvalid = !facultyId;
  const customRoleInvalid = role === "Custom" && !customRole.trim();
  const handleSave = async (): Promise<void> => {
    if (editingFaculty && !isDirty) return;
    setAttempted(true);
    if (facultyInvalid || customRoleInvalid) {
      scrollAndFocusFirstError([facultyInvalid ? "faculty-member" : "faculty-custom-role"]);
      return;
    }
    await onSave();
  };
  const { isDirty } = useDirtySnapshot(
    { facultyId, role, customRole, status },
    `${open}|${editingFaculty?.id ?? "new"}`,
  );

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={editingFaculty ? t("faculty.form.editTitle") : t("sessions.faculty.add")}
      icon={UserCheck}
      cancelLabel={t("common.cancel")}
      saveLabel={t("common.save")}
      onSave={handleSave}
      saving={saving}
      saveDisabled={saving || facultyLoading || (Boolean(editingFaculty) && !isDirty)}
      isDirty={isDirty}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("enrollments.ops.discardDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      error={saveError ?? undefined}
      formId="session-faculty-form"
    >
      <form
        id="session-faculty-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!saving) void handleSave();
        }}
        className="space-y-4"
      >
        <Field
          id="faculty-member"
          label={t("sessions.faculty.selectFaculty")}
          required
          error={attempted && facultyInvalid ? t("common.formPleaseFixErrors") : undefined}
        >
          <FormSelect
            id="faculty-member"
            name="facultyId"
            value={facultyId}
            onChange={onFacultyIdChange}
            options={
              facultyLoading
                ? [{ value: "", label: t("common.loading") }]
                : allFaculty.length > 0
                  ? allFaculty.map((member) => ({
                      value: String(member.id),
                      label: formatFacultyDisplayName(member),
                    }))
                  : [{ value: "", label: t("common.none") }]
            }
            className="w-full"
          />
        </Field>

        <Field id="faculty-role" label={t("sessions.faculty.role")}>
          <FormSelect
            id="faculty-role"
            name="role"
            value={role}
            onChange={onRoleChange}
            options={[
              ...COMMON_FACULTY_ROLES.map((r) => ({ value: r.value, label: t(r.labelKey) })),
              { value: "Custom", label: t("sessions.classes.detail.schedule.custom") },
            ]}
            className="w-full"
          />
        </Field>

        {role === "Custom" && (
          <Field
            id="faculty-custom-role"
            label={t("sessions.faculty.customRoleName")}
            required
            error={attempted && customRoleInvalid ? t("common.formPleaseFixErrors") : undefined}
          >
            <Input
              id="faculty-custom-role"
              name="customRole"
              value={customRole}
              onChange={(e) => onCustomRoleChange(e.target.value)}
              placeholder={t("sessions.faculty.rolePlaceholder")}
            />
          </Field>
        )}

        <Field id="faculty-status" label={t("sessions.faculty.status")}>
          <FormSelect
            id="faculty-status"
            name="status"
            value={status}
            onChange={(val) => onStatusChange(val as "active" | "inactive")}
            options={[
              { value: "active", label: t("sessions.status.active") },
              { value: "inactive", label: t("sessions.classes.detail.status.inactive") },
            ]}
            className="w-full"
          />
        </Field>
      </form>
    </FormModal>
  );
}
