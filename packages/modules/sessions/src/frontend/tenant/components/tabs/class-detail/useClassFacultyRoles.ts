import {
  formatFacultyDisplayName,
  getClassPrimaryFaculty,
  normalizeClassFacultyRoles,
  type FacultyMember,
  type SessionClassFacultyRole,
  type SessionClassFacultyRoleSystemKey,
} from "@mms/contracts";
import type { Class } from "../../../lib/sessionsData";

export type FacultyRoles = Class["facultyRoles"];

export const SYSTEM_ROLE_OPTIONS: readonly {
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

/** Guarantee the class has a primary when it has members; keeps an explicit primary untouched. */
export function withAutoPrimary(roles: FacultyRoles): FacultyRoles {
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
export function withoutBrokenPrimary(roles: FacultyRoles): FacultyRoles {
  const hasPrimary = roles.some((role) => role.members?.some((member) => member.isPrimary));
  return hasPrimary ? roles : withAutoPrimary(roles);
}

export function addFacultyRole(
  roles: FacultyRoles,
  systemKey: SessionClassFacultyRoleSystemKey | null,
  rawName = "",
): { roles: FacultyRoles; error?: "duplicate" } {
  const name = rawName.trim();
  if (!systemKey && !name) return { roles };
  const duplicate = roles.some((role) =>
    systemKey
      ? role.systemKey === systemKey
      : !role.systemKey && role.name?.trim().toLocaleLowerCase() === name.toLocaleLowerCase(),
  );
  if (duplicate) return { roles, error: "duplicate" };
  return {
    roles: [
      ...roles,
      {
        id: crypto.randomUUID(),
        ...(systemKey ? { systemKey } : { name }),
        sortOrder: roles.length,
        members: [],
      },
    ],
  };
}

export function removeFacultyRole(roles: FacultyRoles, roleId: string): FacultyRoles {
  return withoutBrokenPrimary(roles.filter((role) => role.id !== roleId));
}

export function addFacultyMember(
  roles: FacultyRoles,
  roleId: string,
  facultyId: string,
  allFaculty: readonly FacultyMember[],
): FacultyRoles {
  const assigned = new Set(roles.flatMap((r) => (r.members ?? []).map((m) => m.facultyId)));
  if (!facultyId || assigned.has(facultyId)) return roles;
  const faculty = allFaculty.find((f) => String(f.id) === facultyId);
  if (!faculty) return roles;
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
  return withAutoPrimary(next);
}

export function removeFacultyMember(
  roles: FacultyRoles,
  roleId: string,
  memberId: string,
): FacultyRoles {
  const next = roles.map((role) =>
    role.id === roleId
      ? { ...role, members: (role.members ?? []).filter((member) => member.id !== memberId) }
      : role,
  );
  return withoutBrokenPrimary(next);
}

export function replaceFacultyMember(
  roles: FacultyRoles,
  roleId: string,
  memberId: string,
  facultyId: string,
  allFaculty: readonly FacultyMember[],
): FacultyRoles {
  if (!facultyId) return roles;
  const duplicate = roles.some((role) =>
    (role.members ?? []).some((member) => member.id !== memberId && member.facultyId === facultyId),
  );
  if (duplicate) return roles;
  const faculty = allFaculty.find((f) => String(f.id) === facultyId);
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
  return withoutBrokenPrimary(next);
}

export function setPrimaryFacultyMember(
  roles: FacultyRoles,
  roleId: string,
  memberId: string,
): FacultyRoles {
  return roles.map((role) => ({
    ...role,
    members: (role.members ?? []).map((member) => ({
      ...member,
      isPrimary: role.id === roleId && member.id === memberId,
    })),
  }));
}

export function renameCustomRole(roles: FacultyRoles, roleId: string, name: string): FacultyRoles {
  return roles.map((role) => (role.id === roleId && !role.systemKey ? { ...role, name } : role));
}

/**
 * 1-click quick-assign for the Class teacher picker:
 * - Clearing (`""`) removes the current primary member (and removes the lone empty teacher role).
 * - Picking an already-assigned member promotes them to sole primary (no duplicates).
 * - Picking a new member ensures a `teacher` role exists and adds them as sole primary.
 */
export function assignQuickClassTeacher(
  roles: FacultyRoles,
  facultyId: string,
  allFaculty: readonly FacultyMember[],
): FacultyRoles {
  if (!facultyId) {
    const primary = roles
      .flatMap((role) => (role.members ?? []).map((m) => ({ roleId: role.id, member: m })))
      .find((entry) => entry.member.isPrimary);
    if (!primary) return roles;
    const pruned = roles
      .map((role) =>
        role.id === primary.roleId
          ? {
              ...role,
              members: (role.members ?? []).filter((m) => m.id !== primary.member.id),
            }
          : role,
      )
      .filter((role) => !(role.systemKey === "teacher" && (role.members?.length ?? 0) === 0));
    return withoutBrokenPrimary(pruned);
  }

  for (const role of roles) {
    const existing = (role.members ?? []).find((member) => member.facultyId === facultyId);
    if (existing) {
      return setPrimaryFacultyMember(roles, role.id, existing.id);
    }
  }

  const faculty = allFaculty.find((f) => String(f.id) === facultyId);
  if (!faculty) return roles;
  const newMember = {
    id: crypto.randomUUID(),
    facultyId,
    facultyName: formatFacultyDisplayName(faculty),
    isPrimary: true,
  };
  const teacherIndex = roles.findIndex((role) => role.systemKey === "teacher");
  if (teacherIndex >= 0) {
    const teacherRole = roles[teacherIndex];
    const currentMembers = teacherRole.members ?? [];
    const replaceLoneTeacher = currentMembers.length === 1 && currentMembers[0]?.isPrimary;
    return roles.map((role, index) => ({
      ...role,
      members:
        index === teacherIndex
          ? replaceLoneTeacher
            ? [newMember]
            : [...currentMembers.map((m) => ({ ...m, isPrimary: false })), newMember]
          : (role.members ?? []).map((m) => ({ ...m, isPrimary: false })),
    }));
  }
  const cleared = roles.map((role) => ({
    ...role,
    members: (role.members ?? []).map((m) => ({ ...m, isPrimary: false })),
  }));
  const teacherRole: SessionClassFacultyRole = {
    id: crypto.randomUUID(),
    systemKey: "teacher",
    sortOrder: cleared.length,
    members: [newMember],
  };
  return [teacherRole, ...cleared].map((role, index) => ({ ...role, sortOrder: index }));
}

export function normalizeClassFacultyRolesForSave(
  facultyRoles: FacultyRoles,
  draft: Class,
  allFaculty: readonly FacultyMember[],
): {
  facultyRoles: Class["facultyRoles"];
  facultyId: string;
  facultyName: string;
} {
  const normalizedRoles = normalizeClassFacultyRoles(facultyRoles, draft).map((role) => ({
    ...role,
    id: role.id || crypto.randomUUID(),
    members: (role.members ?? []).map((member) => {
      const faculty = allFaculty.find(
        (candidate) => String(candidate.id) === String(member.facultyId),
      );
      return {
        ...member,
        id: member.id || crypto.randomUUID(),
        facultyName: faculty ? formatFacultyDisplayName(faculty) : member.facultyName || "",
        isPrimary: Boolean(member.isPrimary),
      };
    }),
  }));
  const resolvedRoles = withAutoPrimary(normalizedRoles as Class["facultyRoles"]);
  const primary = getClassPrimaryFaculty(resolvedRoles);
  return {
    facultyRoles: resolvedRoles,
    facultyId: primary?.facultyId ?? "",
    facultyName: primary?.facultyName ?? "",
  };
}
