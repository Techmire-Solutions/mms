import React from "react";
import { Plus, UserPlus } from "lucide-react";
import { Button, FORM_INPUT_ERROR, Input } from "@mms/ui";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/ui/app/FormField";
import { FormListFieldCard } from "@mms/fe-core/components/FormPrimitives";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  formatFacultyDisplayName,
  type FacultyMember,
  type SessionClassFacultyRole,
} from "@mms/contracts";
import { ClassFacultyMemberRow, type EditingFacultyMember } from "./ClassFacultyMemberRow";

export type { EditingFacultyMember };

interface ClassFacultyRoleCardProps {
  role: SessionClassFacultyRole;
  roleIndex: number;
  label: string;
  errors: Record<string, string>;
  pendingFacultyId: string;
  activeFaculty: FacultyMember[];
  activeUnassigned: FacultyMember[];
  facultyById: ReadonlyMap<string, FacultyMember>;
  facultyLabel: (facultyId: string, fallbackName?: string) => string;
  memberReplaceOptions: (
    memberId: string,
    currentFacultyId: string,
  ) => { value: string; label: string }[];
  confirmRemove: boolean;
  editingMember: EditingFacultyMember | null;
  facultyLoading: boolean;
  facultyError: boolean;
  onRetryFaculty?: () => void;
  onAddNewFaculty?: () => void;
  onRequestRemoveRole: () => void;
  onCancelRemoveRole: () => void;
  onConfirmRemoveRole: () => void;
  onRenameRole: (name: string) => void;
  onPendingFacultyChange: (facultyId: string) => void;
  onAddMember: () => void;
  onRemoveMember: (memberId: string) => void;
  onSetPrimary: (memberId: string) => void;
  onStartEditMember: (member: EditingFacultyMember) => void;
  onChangeEditFaculty: (facultyId: string) => void;
  onSaveEditMember: () => void;
  onCancelEditMember: () => void;
}

export function ClassFacultyRoleCard({
  role,
  roleIndex,
  label,
  errors,
  pendingFacultyId,
  activeFaculty,
  activeUnassigned,
  facultyById,
  facultyLabel,
  memberReplaceOptions,
  confirmRemove,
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
}: ClassFacultyRoleCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const members = role.members ?? [];
  const memberErrors = members
    .map((member) => ({
      member,
      error:
        errors[`facultyRoles.${role.id}.members.${member.id}.facultyId`] ||
        errors[`facultyRoles.${role.id}.members.${member.id}.isPrimary`],
    }))
    .filter((entry) => Boolean(entry.error));
  const roleError = errors[`facultyRoles.${role.id}.name`];
  const addOptions = activeUnassigned.map((faculty) => ({
    value: String(faculty.id),
    label: formatFacultyDisplayName(faculty),
  }));

  return (
    <FormListFieldCard
      id={`class-faculty-role-${role.id}`}
      index={roleIndex}
      label={label}
      onRemove={onRequestRemoveRole}
      removeLabel={t("sessions.classes.faculty.removeRole")}
    >
      {role.systemKey ? null : (
        <Field
          id={`class-faculty-role-name-${role.id}`}
          label={t("sessions.classes.faculty.roleName")}
          error={roleError}
        >
          <Input
            id={`class-faculty-role-name-${role.id}`}
            name={`class-faculty-role-name-${role.id}`}
            value={role.name ?? ""}
            onChange={(event) => onRenameRole(event.target.value)}
            placeholder={t("sessions.classes.faculty.roleNamePlaceholder")}
            className={roleError ? FORM_INPUT_ERROR : undefined}
            aria-invalid={Boolean(roleError)}
          />
        </Field>
      )}

      {confirmRemove ? (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
        >
          <p className="text-sm text-foreground">
            {t("sessions.classes.faculty.removeRoleWithMembers", {
              role: label,
              count: members.length,
            })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11"
              onClick={onCancelRemoveRole}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="min-h-11"
              onClick={onConfirmRemoveRole}
            >
              {t("sessions.classes.faculty.removeRole")}
            </Button>
          </div>
        </div>
      ) : null}

      {members.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("sessions.classes.faculty.membersEmpty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {members.map((member) => (
            <ClassFacultyMemberRow
              key={member.id}
              roleId={role.id}
              member={member}
              memberName={facultyLabel(member.facultyId, member.facultyName)}
              memberError={errors[`facultyRoles.${role.id}.members.${member.id}.facultyId`]}
              isEditing={editingMember?.memberId === member.id}
              editingFacultyId={editingMember?.facultyId ?? member.facultyId}
              replaceOptions={memberReplaceOptions(member.id, member.facultyId)}
              onSetPrimary={() => onSetPrimary(member.id)}
              onStartEdit={() =>
                onStartEditMember({
                  roleId: role.id,
                  memberId: member.id,
                  facultyId: member.facultyId,
                })
              }
              onChangeEditFaculty={onChangeEditFaculty}
              onSaveEdit={onSaveEditMember}
              onCancelEdit={onCancelEditMember}
              onRemove={() => onRemoveMember(member.id)}
            />
          ))}
        </ul>
      )}

      {memberErrors.some((entry) => entry.error && entry.member.id !== editingMember?.memberId) ? (
        <p role="alert" className="text-xs text-destructive">
          {memberErrors.find((entry) => entry.error)?.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-2 border-t border-border/50 pt-3">
        <div className="min-w-52 flex-1">
          <Field
            id={`class-faculty-add-member-${role.id}`}
            label={t("sessions.classes.faculty.addFaculty")}
          >
            <FormSelect
              id={`class-faculty-add-member-${role.id}`}
              name={`class-faculty-add-member-${role.id}`}
              value={pendingFacultyId}
              onChange={onPendingFacultyChange}
              options={[
                { value: "", label: t("sessions.classes.faculty.selectFaculty") },
                ...addOptions,
              ]}
              disabled={
                facultyLoading ||
                facultyError ||
                activeFaculty.length === 0 ||
                addOptions.length === 0
              }
              className="w-full"
            />
          </Field>
        </div>
        <Button
          type="button"
          size="sm"
          className="min-h-11"
          disabled={!pendingFacultyId || !facultyById.has(pendingFacultyId)}
          onClick={onAddMember}
        >
          <Plus className="size-4" aria-hidden /> {t("sessions.classes.faculty.addFaculty")}
        </Button>
        {onAddNewFaculty ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            onClick={onAddNewFaculty}
          >
            <UserPlus className="size-4" aria-hidden />{" "}
            {t("sessions.classes.faculty.addNewFaculty")}
          </Button>
        ) : null}
      </div>
      {facultyLoading ? (
        <p className="text-xs text-muted-foreground">{t("common.loading")}</p>
      ) : facultyError ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-destructive">{t("faculty.loadFailed")}</p>
          {onRetryFaculty ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11"
              onClick={onRetryFaculty}
            >
              {t("common.retry")}
            </Button>
          ) : null}
        </div>
      ) : activeFaculty.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("sessions.classes.faculty.noActiveFaculty")}
        </p>
      ) : addOptions.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("sessions.classes.faculty.allAssigned")}</p>
      ) : null}
    </FormListFieldCard>
  );
}
