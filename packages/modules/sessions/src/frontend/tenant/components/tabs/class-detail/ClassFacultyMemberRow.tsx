import React from "react";
import { Pencil, Star, X } from "lucide-react";
import { Button } from "@mms/ui";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/ui/app/FormField";
import { useTranslation } from "@mms/fe-core/i18n";
import type { SessionClassFacultyRole } from "@mms/contracts";

export interface EditingFacultyMember {
  roleId: string;
  memberId: string;
  facultyId: string;
}

interface ClassFacultyMemberRowProps {
  roleId: string;
  member: NonNullable<SessionClassFacultyRole["members"]>[number];
  memberName: string;
  memberError?: string;
  isEditing: boolean;
  editingFacultyId: string;
  replaceOptions: { value: string; label: string }[];
  onSetPrimary: () => void;
  onStartEdit: () => void;
  onChangeEditFaculty: (facultyId: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onRemove: () => void;
}

export function ClassFacultyMemberRow({
  member,
  memberName,
  memberError,
  isEditing,
  editingFacultyId,
  replaceOptions,
  onSetPrimary,
  onStartEdit,
  onChangeEditFaculty,
  onSaveEdit,
  onCancelEdit,
  onRemove,
}: ClassFacultyMemberRowProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <li
      id={`class-faculty-member-${member.id}`}
      className="space-y-2 rounded-lg border border-border/70 px-2.5 py-2"
    >
      {isEditing ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-52 flex-1">
            <Field
              id={`class-faculty-member-faculty-${member.id}`}
              label={t("sessions.classes.faculty.selectFaculty")}
              error={memberError}
            >
              <FormSelect
                id={`class-faculty-member-faculty-${member.id}`}
                name={`class-faculty-member-faculty-${member.id}`}
                value={editingFacultyId}
                onChange={onChangeEditFaculty}
                options={replaceOptions}
                aria-invalid={Boolean(memberError)}
                className="w-full"
              />
            </Field>
          </div>
          <Button type="button" size="sm" className="min-h-11" onClick={onSaveEdit}>
            {t("common.save")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            onClick={onCancelEdit}
          >
            {t("common.cancel")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
            {memberName}
          </span>
          {member.isPrimary ? (
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-2xs font-semibold text-primary">
              {t("sessions.classes.faculty.classTeacherBadge")}
            </span>
          ) : null}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="min-h-11 min-w-11"
            aria-label={
              member.isPrimary
                ? t("sessions.classes.faculty.primaryNamed", { name: memberName })
                : t("sessions.classes.faculty.makePrimaryNamed", { name: memberName })
            }
            aria-pressed={member.isPrimary}
            onClick={onSetPrimary}
          >
            <Star
              className={member.isPrimary ? "size-4 fill-primary text-primary" : "size-4"}
              aria-hidden
            />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="min-h-11 min-w-11"
            aria-label={t("sessions.classes.faculty.replaceMember", { name: memberName })}
            onClick={onStartEdit}
          >
            <Pencil className="size-4" aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="min-h-11 min-w-11"
            aria-label={t("sessions.classes.faculty.removeMember", { name: memberName })}
            onClick={onRemove}
          >
            <X className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </li>
  );
}
