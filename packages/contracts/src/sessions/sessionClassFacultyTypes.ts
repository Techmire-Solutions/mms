/**
 * @file sessionClassFacultyTypes.ts
 * @description Class-level faculty role and member schemas, validation, and normalization for Academic Sessions.
 */
import { z } from "zod";
import { generateClientEntityId } from "../core/clientEntityIdUtils.js";

/** Built-in role presets. Presets are localized for display; custom roles carry a visible name. */
export const SessionClassFacultyRoleSystemKeySchema = z.enum([
  "teacher",
  "assistant_teacher",
  "volunteer",
]);
export type SessionClassFacultyRoleSystemKey = z.infer<
  typeof SessionClassFacultyRoleSystemKeySchema
>;

export const SessionClassFacultyMemberSchema = z
  .object({
    id: z.string(),
    facultyId: z.string().min(1, "Faculty is required").max(64),
    facultyName: z.string().optional().default(""),
    isPrimary: z.boolean().optional().default(false),
  })
  .strict();

export const SessionClassFacultyMemberInsertSchema = z
  .object({
    id: z.string().optional(),
    facultyId: z.string().min(1, "Faculty is required").max(64),
    facultyName: z.string().optional().default(""),
    isPrimary: z.boolean().optional().default(false),
  })
  .strict();

export const SessionClassFacultyRoleSchema = z
  .object({
    id: z.string(),
    systemKey: SessionClassFacultyRoleSystemKeySchema.optional(),
    name: z.string().max(100).optional(),
    sortOrder: z.coerce.number().int().nonnegative().optional().default(0),
    members: z.array(SessionClassFacultyMemberSchema).default([]),
  })
  .strict();

export const SessionClassFacultyRoleInsertSchema = z
  .object({
    id: z.string().optional(),
    systemKey: SessionClassFacultyRoleSystemKeySchema.optional(),
    name: z.string().max(100).optional(),
    sortOrder: z.coerce.number().int().nonnegative().optional().default(0),
    members: z.array(SessionClassFacultyMemberInsertSchema).default([]),
  })
  .strict();

export type SessionClassFacultyMember = z.infer<typeof SessionClassFacultyMemberSchema>;
export type SessionClassFacultyMemberInsert = z.infer<typeof SessionClassFacultyMemberInsertSchema>;
export type SessionClassFacultyRole = z.infer<typeof SessionClassFacultyRoleSchema>;
export type SessionClassFacultyRoleInsert = z.infer<typeof SessionClassFacultyRoleInsertSchema>;

/** Validate class-level faculty roles, uniqueness, and single primary member invariants. */
export function validateClassFacultyRoles(
  roles: readonly SessionClassFacultyRoleInsert[],
  ctx: z.RefinementCtx,
): void {
  const systemKeys = new Set<string>();
  const customNames = new Set<string>();
  const facultyIds = new Set<string>();
  let primaryCount = 0;

  roles.forEach((role, roleIndex) => {
    const systemKey = role.systemKey;
    const name = role.name?.trim() || "";
    if (!systemKey && !name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["facultyRoles", roleIndex, "name"],
        message: "Role name is required",
      });
    }
    if (systemKey && name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["facultyRoles", roleIndex, "name"],
        message: "A role cannot have both a preset and a custom name",
      });
    }
    if (systemKey) {
      if (systemKeys.has(systemKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["facultyRoles", roleIndex, "systemKey"],
          message: "Role is already added to this class",
        });
      }
      systemKeys.add(systemKey);
    }
    if (name) {
      const normalized = name.toLocaleLowerCase();
      if (customNames.has(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["facultyRoles", roleIndex, "name"],
          message: "Role name must be unique",
        });
      }
      customNames.add(normalized);
    }
    role.members.forEach((member, memberIndex) => {
      const facultyId = member.facultyId?.trim();
      if (!facultyId) return;
      if (facultyIds.has(facultyId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["facultyRoles", roleIndex, "members", memberIndex, "facultyId"],
          message: "Faculty is already assigned to this class",
        });
      }
      facultyIds.add(facultyId);
      if (member.isPrimary) {
        primaryCount += 1;
        if (primaryCount > 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["facultyRoles", roleIndex, "members", memberIndex, "isPrimary"],
            message: "Only one primary teacher can be selected",
          });
        }
      }
    });
  });
}

/**
 * Normalizes the class faculty payload. A supplied `facultyRoles` array (even empty) is
 * authoritative. When it is omitted, a legacy lead instructor becomes a Teacher preset with a
 * primary member so older callers keep their class-card/lead behaviour.
 */
export function normalizeClassFacultyRoles(
  facultyRoles: readonly SessionClassFacultyRoleInsert[] | undefined,
  legacy: { facultyId?: string | null; facultyName?: string | null },
): SessionClassFacultyRoleInsert[] {
  const source: readonly SessionClassFacultyRoleInsert[] =
    facultyRoles !== undefined
      ? facultyRoles
      : (() => {
          const facultyId = legacy.facultyId?.trim();
          if (!facultyId) return [];
          return [
            {
              systemKey: "teacher" as const,
              sortOrder: 0,
              members: [
                {
                  facultyId,
                  facultyName: legacy.facultyName?.trim() ?? "",
                  isPrimary: true,
                },
              ],
            },
          ];
        })();

  return source.map((role, roleIndex) => ({
    ...role,
    id: role.id || generateClientEntityId("cfr", "-"),
    sortOrder: role.sortOrder ?? roleIndex,
    members: (role.members ?? []).map((member) => ({
      ...member,
      id: member.id || generateClientEntityId("cfm", "-"),
    })),
  }));
}

/** The class's display/legacy lead is the explicitly primary member, if any. */
export function getClassPrimaryFaculty(
  facultyRoles:
    | readonly {
        members?: readonly { facultyId: string; facultyName?: string; isPrimary?: boolean }[];
      }[]
    | undefined,
): { facultyId: string; facultyName: string } | null {
  for (const role of facultyRoles ?? []) {
    for (const member of role.members ?? []) {
      if (member.isPrimary) {
        return { facultyId: member.facultyId, facultyName: member.facultyName ?? "" };
      }
    }
  }
  return null;
}
