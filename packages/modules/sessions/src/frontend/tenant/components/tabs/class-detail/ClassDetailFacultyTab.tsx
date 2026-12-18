import React, { useMemo, useState } from "react";
import { ExternalLink, UserCheck, UserPlus } from "lucide-react";
import { Button } from "@mms/ui";
import { FormSelect } from "@mms/fe-core/components/FormSelect";
import { Field } from "@mms/ui/app/FormField";
import { useTranslation } from "@mms/fe-core/i18n";
import {
  formatFacultyDisplayName,
  getClassPrimaryFaculty,
  type FacultyMember,
  type SessionClassFacultyRole,
  type SessionClassFacultyRoleSystemKey,
} from "@mms/contracts";
import type { SessionsFacultyQuickCreateComponent } from "../../../host";
import type { Class } from "../../../lib/sessionsData";
import type { EditingFacultyMember } from "./ClassFacultyRoleCard";
import { ClassFacultyRolesDisclosure } from "./ClassFacultyRolesDisclosure";
import {
  SYSTEM_ROLE_OPTIONS,
  addFacultyMember,
  addFacultyRole,
  assignQuickClassTeacher,
  removeFacultyMember,
  removeFacultyRole,
  renameCustomRole,
  replaceFacultyMember,
  setPrimaryFacultyMember,
  type FacultyRoles,
} from "./useClassFacultyRoles";

interface ClassDetailFacultyTabProps {
  classDraft: Class;
  updateDraft: <K extends keyof Class>(field: K, value: Class[K]) => void;
  errors: Record<string, string>;
  activeFaculty: FacultyMember[];
  allFaculty: FacultyMember[];
  facultyLoading?: boolean;
  facultyError?: boolean;
  onRetryFaculty?: () => void;
  /** App-supplied Faculty form. Omitted in environments without the Faculty module. */
  QuickCreateFacultyModal?: SessionsFacultyQuickCreateComponent;
}

function hasAdvancedRoles(roles: FacultyRoles): boolean {
  return (
    roles.length > 1 ||
    roles.some(
      (role) => !role.systemKey || role.systemKey !== "teacher" || (role.members?.length ?? 0) > 1,
    )
  );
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
  QuickCreateFacultyModal,
}: ClassDetailFacultyTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const roles = useMemo(() => classDraft.facultyRoles ?? [], [classDraft.facultyRoles]);
  const [pendingFacultyByRole, setPendingFacultyByRole] = useState<Record<string, string>>({});
  const [roleAddError, setRoleAddError] = useState<string | undefined>();
  const [confirmRemoveRoleId, setConfirmRemoveRoleId] = useState<string | undefined>();
  const [editingMember, setEditingMember] = useState<EditingFacultyMember | null>(null);
  const [moreRolesOpen, setMoreRolesOpen] = useState(() => hasAdvancedRoles(roles));
  const [quickCreateTarget, setQuickCreateTarget] = useState<
    { kind: "teacher" } | { kind: "role"; roleId: string } | null
  >(null);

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

  const handleAddRole = (systemKey: SessionClassFacultyRoleSystemKey | null, rawName = "") => {
    const res = addFacultyRole(roles, systemKey, rawName);
    if (res.error === "duplicate") {
      setRoleAddError(t("sessions.classes.faculty.roleDuplicate"));
      return;
    }
    setRoles(res.roles);
  };

  const resolveRoleLabel = (label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    const system = SYSTEM_ROLE_OPTIONS.find(
      (option) => systemLabel(option.systemKey).toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
    );
    if (system) handleAddRole(system.systemKey);
    else handleAddRole(null, trimmed);
  };

  const primaryTeacherId = getClassPrimaryFaculty(roles)?.facultyId ?? "";
  const quickTeacherOptions = useMemo(() => {
    const opts = new Map<string, string>();
    for (const faculty of activeFaculty) {
      if (faculty?.id) opts.set(String(faculty.id), formatFacultyDisplayName(faculty));
    }
    if (primaryTeacherId && !opts.has(primaryTeacherId)) {
      const fallback = facultyById.get(primaryTeacherId);
      opts.set(
        primaryTeacherId,
        fallback
          ? formatFacultyDisplayName(fallback)
          : t("sessions.classes.faculty.unknownFaculty"),
      );
    }
    return [
      { value: "", label: t("sessions.classes.faculty.selectFaculty") },
      ...Array.from(opts, ([value, label]) => ({ value, label })),
    ];
  }, [activeFaculty, primaryTeacherId, facultyById, t]);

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
      if (!otherAssigned.has(id)) options.set(id, formatFacultyDisplayName(faculty));
    }
    if (!options.has(currentFacultyId)) {
      options.set(currentFacultyId, facultyLabel(currentFacultyId));
    }
    return [{ value: "", label: t("sessions.classes.faculty.selectFaculty") }].concat(
      Array.from(options, ([value, label]) => ({ value, label })),
    );
  };

  const handleFacultyCreated = (faculty: FacultyMember) => {
    const target = quickCreateTarget;
    // The Faculty form closes itself after its save flow completes; do not unmount it early
    // (a user-account failure must still be visible in the nested form).
    const facultyId = String(faculty.id ?? "");
    if (!target || !facultyId) return;
    const pool = [...allFaculty.filter((member) => String(member.id) !== facultyId), faculty];
    if (target.kind === "teacher") {
      setRoles(assignQuickClassTeacher(roles, facultyId, pool));
    } else {
      setRoles(addFacultyMember(roles, target.roleId, facultyId, pool));
    }
  };

  const hasRoleErrors = Object.keys(errors).some((key) => key.startsWith("facultyRoles."));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <UserCheck className="size-4 text-primary" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-foreground">
          {t("sessions.classes.faculty.sectionTitle")}
        </h3>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <Field id="class-quick-teacher" label={t("sessions.classes.faculty.quickTeacherLabel")}>
            <FormSelect
              id="class-quick-teacher"
              name="quickClassTeacher"
              value={primaryTeacherId}
              onChange={(value) => setRoles(assignQuickClassTeacher(roles, value, allFaculty))}
              options={quickTeacherOptions}
              disabled={
                facultyLoading || facultyError || (activeFaculty.length === 0 && !primaryTeacherId)
              }
              className="w-full"
            />
          </Field>
        </div>
        {QuickCreateFacultyModal ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            onClick={() => setQuickCreateTarget({ kind: "teacher" })}
          >
            <UserPlus className="size-4" aria-hidden />{" "}
            {t("sessions.classes.faculty.addNewFaculty")}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span>{t("sessions.classes.faculty.facultyModuleHint")}</span>
        <a
          href="/faculty"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-9 items-center gap-1 rounded-md px-1 font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
        >
          {t("sessions.classes.faculty.openFacultyModule")}
          <ExternalLink className="size-3" aria-hidden />
        </a>
      </div>

      <ClassFacultyRolesDisclosure
        roles={roles}
        open={moreRolesOpen}
        onOpenChange={setMoreRolesOpen}
        hasRoleErrors={hasRoleErrors}
        errors={errors}
        roleAddError={roleAddError}
        availableSystemLabels={availableSystemLabels}
        pendingFacultyByRole={pendingFacultyByRole}
        activeFaculty={activeFaculty}
        activeUnassigned={activeUnassigned}
        facultyById={facultyById}
        roleLabel={roleLabel}
        facultyLabel={facultyLabel}
        memberReplaceOptions={memberReplaceOptions}
        confirmRemoveRoleId={confirmRemoveRoleId}
        editingMember={editingMember}
        facultyLoading={facultyLoading}
        facultyError={facultyError}
        onRetryFaculty={onRetryFaculty}
        onAddNewFaculty={
          QuickCreateFacultyModal
            ? (roleId) => setQuickCreateTarget({ kind: "role", roleId })
            : undefined
        }
        onRequestRemoveRole={(role) => {
          if ((role.members?.length ?? 0) === 0) {
            setRoles(removeFacultyRole(roles, role.id));
            if (editingMember?.roleId === role.id) setEditingMember(null);
          } else {
            setConfirmRemoveRoleId(role.id);
          }
        }}
        onCancelRemoveRole={() => setConfirmRemoveRoleId(undefined)}
        onConfirmRemoveRole={(roleId) => {
          setRoles(removeFacultyRole(roles, roleId));
          setConfirmRemoveRoleId(undefined);
          if (editingMember?.roleId === roleId) setEditingMember(null);
        }}
        onRenameRole={(roleId, name) => setRoles(renameCustomRole(roles, roleId, name))}
        onPendingFacultyChange={(roleId, facultyId) =>
          setPendingFacultyByRole((prev) => ({ ...prev, [roleId]: facultyId }))
        }
        onAddMember={(roleId) => {
          const facultyId = pendingFacultyByRole[roleId];
          if (!facultyId) return;
          setRoles(addFacultyMember(roles, roleId, facultyId, allFaculty));
          setPendingFacultyByRole((prev) => {
            const next = { ...prev };
            delete next[roleId];
            return next;
          });
        }}
        onRemoveMember={(roleId, memberId) => {
          setRoles(removeFacultyMember(roles, roleId, memberId));
          if (editingMember?.memberId === memberId) setEditingMember(null);
        }}
        onSetPrimary={(roleId, memberId) =>
          setRoles(setPrimaryFacultyMember(roles, roleId, memberId))
        }
        onStartEditMember={setEditingMember}
        onChangeEditFaculty={(facultyId) =>
          setEditingMember((prev) => (prev ? { ...prev, facultyId } : null))
        }
        onSaveEditMember={() => {
          if (!editingMember) return;
          setRoles(
            replaceFacultyMember(
              roles,
              editingMember.roleId,
              editingMember.memberId,
              editingMember.facultyId,
              allFaculty,
            ),
          );
          setEditingMember(null);
        }}
        onCancelEditMember={() => setEditingMember(null)}
        onResolveRoleLabel={resolveRoleLabel}
      />

      {QuickCreateFacultyModal && quickCreateTarget ? (
        <QuickCreateFacultyModal
          open
          contextLabel={
            classDraft.name.trim()
              ? t("sessions.classes.faculty.addNewFacultyForClass", {
                  name: classDraft.name.trim(),
                })
              : undefined
          }
          onClose={() => setQuickCreateTarget(null)}
          onCreated={handleFacultyCreated}
        />
      ) : null}
    </div>
  );
}
