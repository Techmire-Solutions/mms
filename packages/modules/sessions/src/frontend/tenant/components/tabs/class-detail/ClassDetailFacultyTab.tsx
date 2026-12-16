import React, { useMemo, useState } from "react";
import { ExternalLink, Pencil, Plus, Star, X } from "lucide-react";
import { Button, FORM_INPUT_ERROR, Input } from "@mms/ui";
import { EditableSelect } from "@mms/fe-core/components/EditableSelect";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/ui/app/FormField";
import { FormCollectionShell, FormListFieldCard } from "@mms/fe-core/components/FormPrimitives";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  formatFacultyDisplayName,
  type FacultyMember,
  type SessionClassFacultyRole,
  type SessionClassFacultyRoleSystemKey,
} from "@mms/contracts";
import type { Class } from "../../../lib/sessionsData";

const SYSTEM_ROLE_OPTIONS: readonly {
  systemKey: SessionClassFacultyRoleSystemKey;
  labelKey:
    | "sessions.classes.faculty.role.teacher"
    | "sessions.classes.faculty.role.assistantTeacher"
    | "sessions.classes.faculty.role.volunteer";
}[] = [
  { systemKey: "teacher", labelKey: "sessions.classes.faculty.role.teacher" },
  { systemKey: "assistant_teacher", labelKey: "sessions.classes.faculty.role.assistantTeacher" },
  { systemKey: "volunteer", labelKey: "sessions.classes.faculty.role.volunteer" },
];

type FacultyRoles = Class["facultyRoles"];

interface ClassDetailFacultyTabProps {
  classDraft: Class;
  updateDraft: <K extends keyof Class>(field: K, value: Class[K]) => void;
  errors: Record<string, string>;
  /** Active directory records shown as new-assignment choices. */
  activeFaculty: FacultyMember[];
  /** Active records plus already-assigned inactive records, for display name resolution. */
  allFaculty: FacultyMember[];
  /** Faculty-directory loading/error state for the picker (not the class team itself). */
  facultyLoading?: boolean;
  facultyError?: boolean;
  onRetryFaculty?: () => void;
}

/** Guarantee the class has a primary when it has members; keeps an explicit primary untouched. */
function withAutoPrimary(roles: FacultyRoles): FacultyRoles {
  if (roles.some((role) => role.members?.some((member) => member.isPrimary))) return roles;
  const roleIndex = roles.findIndex((role) => (role.members?.length ?? 0) > 0);
  if (roleIndex < 0) return roles;
  return roles.map((role, index) =>
    index === roleIndex
      ? {
          ...role,
          members: role.members.map((member, memberIndex) =>
            memberIndex === 0 ? { ...member, isPrimary: true } : member,
          ),
        }
      : role,
  );
}

/** Keeps one primary when the current one was removed, choosing the first remaining member. */
function withoutBrokenPrimary(roles: FacultyRoles): FacultyRoles {
  const hasPrimary = roles.some((role) => role.members?.some((member) => member.isPrimary));
  return hasPrimary ? roles : withAutoPrimary(roles);
}

export function ClassDetailFacultyTab({
  classDraft,
  updateDraft,
  errors,
  activeFaculty,
  allFaculty,
  facultyLoading = false,
  facultyError = false,
  onRetryFaculty,
}: ClassDetailFacultyTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const roles = useMemo(() => classDraft.facultyRoles ?? [], [classDraft.facultyRoles]);
  const [pendingFacultyByRole, setPendingFacultyByRole] = useState<Record<string, string>>({});
  const [roleAddError, setRoleAddError] = useState<string | undefined>();
  const [confirmRemoveRoleId, setConfirmRemoveRoleId] = useState<string | undefined>();
  const [editingMember, setEditingMember] = useState<{
    roleId: string;
    memberId: string;
    facultyId: string;
  } | null>(null);

  const facultyById = useMemo(() => {
    const map = new Map<string, FacultyMember>();
    for (const member of allFaculty) {
      if (member?.id) map.set(String(member.id), member);
    }
    return map;
  }, [allFaculty]);

  const assignedFacultyIds = useMemo(
    () => new Set(roles.flatMap((role) => (role.members ?? []).map((member) => member.facultyId))),
    [roles],
  );

  const systemLabel = (key: SessionClassFacultyRoleSystemKey): string => {
    const option = SYSTEM_ROLE_OPTIONS.find((candidate) => candidate.systemKey === key);
    return option ? t(option.labelKey) : key;
  };

  const roleLabel = (role: SessionClassFacultyRole): string =>
    role.systemKey
      ? systemLabel(role.systemKey)
      : role.name?.trim() || t("sessions.classes.faculty.customRole");

  const facultyLabel = (facultyId: string, fallbackName?: string): string => {
    const faculty = facultyById.get(facultyId);
    if (faculty) return formatFacultyDisplayName(faculty);
    return fallbackName?.trim() || t("sessions.classes.faculty.unknownFaculty");
  };

  const setRoles = (next: FacultyRoles) => {
    updateDraft("facultyRoles", next);
    setRoleAddError(undefined);
  };

  const addRole = (systemKey: SessionClassFacultyRoleSystemKey | null, rawName = "") => {
    const name = rawName.trim();
    if (!systemKey && !name) return;
    const duplicate = roles.some((role) =>
      systemKey
        ? role.systemKey === systemKey
        : !role.systemKey && role.name?.trim().toLocaleLowerCase() === name.toLocaleLowerCase(),
    );
    if (duplicate) {
      setRoleAddError(t("sessions.classes.faculty.roleDuplicate"));
      return;
    }
    const next: FacultyRoles = [
      ...roles,
      {
        id: crypto.randomUUID(),
        ...(systemKey ? { systemKey } : { name }),
        sortOrder: roles.length,
        members: [],
      },
    ];
    setRoles(next);
  };

  const resolveRoleLabel = (label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    const system = SYSTEM_ROLE_OPTIONS.find(
      (option) => systemLabel(option.systemKey).toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
    );
    if (system) addRole(system.systemKey);
    else addRole(null, trimmed);
  };

  const commitCustomRole = (raw: string): string => {
    resolveRoleLabel(raw);
    return "";
  };

  const removeRole = (roleId: string) => {
    setRoles(withoutBrokenPrimary(roles.filter((role) => role.id !== roleId)));
    setConfirmRemoveRoleId(undefined);
    if (editingMember?.roleId === roleId) setEditingMember(null);
  };

  const requestRemoveRole = (role: SessionClassFacultyRole) => {
    if ((role.members?.length ?? 0) === 0) {
      removeRole(role.id);
      return;
    }
    setConfirmRemoveRoleId(role.id);
  };

  const addMember = (roleId: string) => {
    const facultyId = pendingFacultyByRole[roleId];
    if (!facultyId || assignedFacultyIds.has(facultyId)) return;
    const faculty = facultyById.get(facultyId);
    if (!faculty) return;
    const next = roles.map((role) =>
      role.id === roleId
        ? {
            ...role,
            members: [
              ...(role.members ?? []),
              {
                id: crypto.randomUUID(),
                facultyId,
                facultyName: formatFacultyDisplayName(faculty),
                isPrimary: false,
              },
            ],
          }
        : role,
    );
    setRoles(withAutoPrimary(next));
    setPendingFacultyByRole((prev) => {
      const nextPending = { ...prev };
      delete nextPending[roleId];
      return nextPending;
    });
  };

  const removeMember = (roleId: string, memberId: string) => {
    const next = roles.map((role) =>
      role.id === roleId
        ? { ...role, members: (role.members ?? []).filter((member) => member.id !== memberId) }
        : role,
    );
    setRoles(withoutBrokenPrimary(next));
    if (editingMember?.memberId === memberId) setEditingMember(null);
  };

  const saveMember = () => {
    if (!editingMember) return;
    const { roleId, memberId, facultyId } = editingMember;
    if (!facultyId) return;
    const duplicate = roles.some((role) =>
      (role.members ?? []).some(
        (member) => member.id !== memberId && member.facultyId === facultyId,
      ),
    );
    if (duplicate) return;
    const faculty = facultyById.get(facultyId);
    const next = roles.map((role) =>
      role.id === roleId
        ? {
            ...role,
            members: (role.members ?? []).map((member) =>
              member.id === memberId
                ? {
                    ...member,
                    facultyId,
                    facultyName: faculty ? formatFacultyDisplayName(faculty) : member.facultyName,
                  }
                : member,
            ),
          }
        : role,
    );
    setRoles(withoutBrokenPrimary(next));
    setEditingMember(null);
  };

  const setPrimary = (roleId: string, memberId: string) => {
    setRoles(
      roles.map((role) => ({
        ...role,
        members: (role.members ?? []).map((member) => ({
          ...member,
          isPrimary: role.id === roleId && member.id === memberId,
        })),
      })),
    );
  };

  const renameCustomRole = (roleId: string, name: string) => {
    setRoles(
      roles.map((role) => (role.id === roleId && !role.systemKey ? { ...role, name } : role)),
    );
  };

  const activeUnassigned = activeFaculty.filter(
    (faculty) => faculty?.id && !assignedFacultyIds.has(String(faculty.id)),
  );

  const availableSystemLabels = SYSTEM_ROLE_OPTIONS.filter(
    (option) => !roles.some((role) => role.systemKey === option.systemKey),
  ).map((option) => systemLabel(option.systemKey));

  const memberReplaceOptions = (memberId: string, currentFacultyId: string) => {
    const otherAssigned = new Set(
      roles.flatMap((role) =>
        (role.members ?? [])
          .filter((member) => member.id !== memberId)
          .map((member) => member.facultyId),
      ),
    );
    const options = new Map<string, string>();
    for (const faculty of activeFaculty) {
      const id = String(faculty.id);
      if (otherAssigned.has(id)) continue;
      options.set(id, formatFacultyDisplayName(faculty));
    }
    if (!options.has(currentFacultyId)) {
      options.set(currentFacultyId, facultyLabel(currentFacultyId));
    }
    return [{ value: "", label: t("sessions.classes.faculty.selectFaculty") }].concat(
      Array.from(options, ([value, label]) => ({ value, label })),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <span>{t("sessions.classes.faculty.facultyModuleHint")}</span>
        <a
          href="/faculty"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
        >
          {t("sessions.classes.faculty.openFacultyModule")}
          <ExternalLink className="size-3" aria-hidden />
        </a>
      </div>

      <Field
        id="class-faculty-add-role"
        label={t("sessions.classes.faculty.addRole")}
        error={roleAddError}
      >
        <EditableSelect
          id="class-faculty-add-role"
          name="class-faculty-add-role"
          value=""
          options={availableSystemLabels}
          onChange={resolveRoleLabel}
          onCommitAdd={commitCustomRole}
          placeholder={t("sessions.classes.faculty.selectRole")}
          addPlaceholder={t("sessions.classes.faculty.roleNamePlaceholder")}
          addHint={t("sessions.classes.faculty.customRole")}
          className="w-full sm:w-72"
          aria-invalid={Boolean(roleAddError)}
        />
      </Field>

      <FormCollectionShell
        isEmpty={roles.length === 0}
        emptyMessage={t("sessions.classes.faculty.rolesEmpty")}
        addLabel={t("sessions.classes.faculty.addRole")}
        onAdd={() => undefined}
        allowAdd={false}
        listKey="class-faculty-roles"
      >
        {roles.map((role, roleIndex) => {
          const label = roleLabel(role);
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
          const pendingId = pendingFacultyByRole[role.id] ?? "";
          const addOptions = activeUnassigned.map((faculty) => ({
            value: String(faculty.id),
            label: formatFacultyDisplayName(faculty),
          }));
          const editing = editingMember?.roleId === role.id ? editingMember : null;
          return (
            <FormListFieldCard
              key={role.id}
              id={`class-faculty-role-${role.id}`}
              index={roleIndex}
              label={label}
              onRemove={() => requestRemoveRole(role)}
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
                    onChange={(event) => renameCustomRole(role.id, event.target.value)}
                    placeholder={t("sessions.classes.faculty.roleNamePlaceholder")}
                    className={roleError ? FORM_INPUT_ERROR : undefined}
                    aria-invalid={Boolean(roleError)}
                  />
                </Field>
              )}

              {confirmRemoveRoleId === role.id ? (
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
                      onClick={() => setConfirmRemoveRoleId(undefined)}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="min-h-11"
                      onClick={() => removeRole(role.id)}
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
                  {members.map((member) => {
                    const isEditing = editing?.memberId === member.id;
                    const memberName = facultyLabel(member.facultyId, member.facultyName);
                    const memberError =
                      errors[`facultyRoles.${role.id}.members.${member.id}.facultyId`];
                    return (
                      <li
                        key={member.id}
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
                                  value={editing.facultyId}
                                  onChange={(value) =>
                                    setEditingMember({ ...editing, facultyId: value })
                                  }
                                  options={memberReplaceOptions(member.id, member.facultyId)}
                                  aria-invalid={Boolean(memberError)}
                                  className="w-full"
                                />
                              </Field>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              className="min-h-11"
                              onClick={saveMember}
                            >
                              {t("common.save")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="min-h-11"
                              onClick={() => setEditingMember(null)}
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
                                {t("sessions.classes.faculty.primaryBadge")}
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
                                  : t("sessions.classes.faculty.makePrimaryNamed", {
                                      name: memberName,
                                    })
                              }
                              aria-pressed={member.isPrimary}
                              onClick={() => setPrimary(role.id, member.id)}
                            >
                              <Star
                                className={
                                  member.isPrimary ? "size-4 fill-primary text-primary" : "size-4"
                                }
                                aria-hidden
                              />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="min-h-11 min-w-11"
                              aria-label={t("sessions.classes.faculty.replaceMember", {
                                name: memberName,
                              })}
                              onClick={() =>
                                setEditingMember({
                                  roleId: role.id,
                                  memberId: member.id,
                                  facultyId: member.facultyId,
                                })
                              }
                            >
                              <Pencil className="size-4" aria-hidden />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="min-h-11 min-w-11"
                              aria-label={t("sessions.classes.faculty.removeMember", {
                                name: memberName,
                              })}
                              onClick={() => removeMember(role.id, member.id)}
                            >
                              <X className="size-4" aria-hidden />
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {memberErrors.some(
                (entry) => entry.error && entry.member.id !== editing?.memberId,
              ) ? (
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
                      value={pendingId}
                      onChange={(value) =>
                        setPendingFacultyByRole((prev) => ({ ...prev, [role.id]: value }))
                      }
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
                  disabled={!pendingId || !facultyById.has(pendingId)}
                  onClick={() => addMember(role.id)}
                >
                  <Plus className="size-4" aria-hidden /> {t("sessions.classes.faculty.addFaculty")}
                </Button>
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
                <p className="text-xs text-muted-foreground">
                  {t("sessions.classes.faculty.allAssigned")}
                </p>
              ) : null}
            </FormListFieldCard>
          );
        })}
      </FormCollectionShell>
    </div>
  );
}
