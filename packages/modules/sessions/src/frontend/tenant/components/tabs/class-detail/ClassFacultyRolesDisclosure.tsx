import React from "react";
import { Layers } from "lucide-react";
import { DisclosureSection } from "@mms/ui/app/DisclosureSection";
import { EditableSelect } from "@mms/fe-core/components/EditableSelect";
import { Field } from "@mms/ui/app/FormField";
import { FormCollectionShell } from "@mms/fe-core/components/FormPrimitives";
import { useTranslation } from "@mms/fe-core/i18n";
import type { FacultyMember, SessionClassFacultyRole } from "@mms/contracts";
import { ClassFacultyRoleCard, type EditingFacultyMember } from "./ClassFacultyRoleCard";

interface ClassFacultyRolesDisclosureProps {
  roles: SessionClassFacultyRole[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasRoleErrors: boolean;
  errors: Record<string, string>;
  roleAddError?: string;
  availableSystemLabels: string[];
  pendingFacultyByRole: Record<string, string>;
  activeFaculty: FacultyMember[];
  activeUnassigned: FacultyMember[];
  facultyById: ReadonlyMap<string, FacultyMember>;
  roleLabel: (role: SessionClassFacultyRole) => string;
  facultyLabel: (facultyId: string, fallbackName?: string) => string;
  memberReplaceOptions: (
    memberId: string,
    currentFacultyId: string,
  ) => { value: string; label: string }[];
  confirmRemoveRoleId?: string;
  editingMember: EditingFacultyMember | null;
  facultyLoading: boolean;
  facultyError: boolean;
  onRetryFaculty?: () => void;
  onAddNewFaculty?: (roleId: string) => void;
  onRequestRemoveRole: (role: SessionClassFacultyRole) => void;
  onCancelRemoveRole: () => void;
  onConfirmRemoveRole: (roleId: string) => void;
  onRenameRole: (roleId: string, name: string) => void;
  onPendingFacultyChange: (roleId: string, facultyId: string) => void;
  onAddMember: (roleId: string) => void;
  onRemoveMember: (roleId: string, memberId: string) => void;
  onSetPrimary: (roleId: string, memberId: string) => void;
  onStartEditMember: (member: EditingFacultyMember) => void;
  onChangeEditFaculty: (facultyId: string) => void;
  onSaveEditMember: () => void;
  onCancelEditMember: () => void;
  onResolveRoleLabel: (label: string) => void;
}

export function ClassFacultyRolesDisclosure({
  roles,
  open,
  onOpenChange,
  hasRoleErrors,
  errors,
  roleAddError,
  availableSystemLabels,
  pendingFacultyByRole,
  activeFaculty,
  activeUnassigned,
  facultyById,
  roleLabel,
  facultyLabel,
  memberReplaceOptions,
  confirmRemoveRoleId,
  editingMember,
  facultyLoading,
  facultyError,
  onRetryFaculty,
  onAddNewFaculty,
  onRequestRemoveRole,
  onCancelRemoveRole,
  onConfirmRemoveRole,
  onRenameRole,
  onPendingFacultyChange,
  onAddMember,
  onRemoveMember,
  onSetPrimary,
  onStartEditMember,
  onChangeEditFaculty,
  onSaveEditMember,
  onCancelEditMember,
  onResolveRoleLabel,
}: ClassFacultyRolesDisclosureProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <DisclosureSection
      id="class-additional-roles-section"
      icon={Layers}
      title={t("sessions.classes.faculty.moreRolesSection")}
      summary={
        roles.length > 0
          ? t("sessions.classes.faculty.moreRolesSummaryCount", { count: roles.length })
          : t("sessions.classes.faculty.moreRolesSummaryNone")
      }
      open={open}
      onOpenChange={onOpenChange}
      hasError={hasRoleErrors}
      errorLabel={t("sessions.form.sectionHasErrors")}
    >
      <FormCollectionShell
        isEmpty={roles.length === 0}
        emptyMessage={t("sessions.classes.faculty.rolesEmpty")}
        addLabel={t("sessions.classes.faculty.addRole")}
        onAdd={() => undefined}
        allowAdd={false}
        listKey="class-faculty-roles"
      >
        {roles.map((role, roleIndex) => (
          <ClassFacultyRoleCard
            key={role.id}
            role={role}
            roleIndex={roleIndex}
            label={roleLabel(role)}
            errors={errors}
            pendingFacultyId={pendingFacultyByRole[role.id] ?? ""}
            activeFaculty={activeFaculty}
            activeUnassigned={activeUnassigned}
            facultyById={facultyById}
            facultyLabel={facultyLabel}
            memberReplaceOptions={memberReplaceOptions}
            confirmRemove={confirmRemoveRoleId === role.id}
            editingMember={editingMember?.roleId === role.id ? editingMember : null}
            facultyLoading={facultyLoading}
            facultyError={facultyError}
            onRetryFaculty={onRetryFaculty}
            onAddNewFaculty={onAddNewFaculty ? () => onAddNewFaculty(role.id) : undefined}
            onRequestRemoveRole={() => onRequestRemoveRole(role)}
            onCancelRemoveRole={onCancelRemoveRole}
            onConfirmRemoveRole={() => onConfirmRemoveRole(role.id)}
            onRenameRole={(name) => onRenameRole(role.id, name)}
            onPendingFacultyChange={(facultyId) => onPendingFacultyChange(role.id, facultyId)}
            onAddMember={() => onAddMember(role.id)}
            onRemoveMember={(memberId) => onRemoveMember(role.id, memberId)}
            onSetPrimary={(memberId) => onSetPrimary(role.id, memberId)}
            onStartEditMember={onStartEditMember}
            onChangeEditFaculty={onChangeEditFaculty}
            onSaveEditMember={onSaveEditMember}
            onCancelEditMember={onCancelEditMember}
          />
        ))}
      </FormCollectionShell>

      <Field
        id="class-faculty-add-role"
        label={t("sessions.classes.faculty.moreRolesLabel")}
        error={roleAddError}
      >
        <EditableSelect
          id="class-faculty-add-role"
          name="class-faculty-add-role"
          value=""
          options={availableSystemLabels}
          onChange={onResolveRoleLabel}
          onCommitAdd={(raw) => {
            onResolveRoleLabel(raw);
            return "";
          }}
          placeholder={t("sessions.classes.faculty.selectRole")}
          addPlaceholder={t("sessions.classes.faculty.roleNamePlaceholder")}
          addHint={t("sessions.classes.faculty.customRole")}
          className="w-full sm:w-72"
          aria-invalid={Boolean(roleAddError)}
        />
      </Field>
    </DisclosureSection>
  );
}
