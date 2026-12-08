import { requireTenant } from "@mms/be-core/http";
import { withTenant } from "@mms/db/context";
import { broadcastCollection } from "@mms/be-core/realtime";
import { revokeAllUserSessions, revokeUserSessionKeys } from "@mms/be-core/auth/sessionRevocation";
import { HttpDomainError } from "@mms/be-core/http/errors";
import {
  type WorkspaceUser,
  bulkUpdateWorkspaceUsersSchema,
  normalizeAssignableRoleId,
  canAssignRole,
  canManageTargetUser,
  isPlatformManagedRole,
} from "@mms/contracts";
import {
  deleteRefreshTokensForUser,
  getHydratedUsers,
  invalidateTenantRbac,
  isFacultyDesignationRoleLocked,
  type PersistedUser,
  saveUsers,
} from "../deps.js";
import type { UsersRepository } from "../repository/usersRepository.js";
import { recordUserActivityLog } from "./userActivityLogUseCases.js";
import { assertFacultyRoleAllowed } from "./userCreationUseCases.js";
import { sanitizeBulkUserRow } from "./userBulkUpsertSanitize.js";
import { isActiveAdmin, lockAndCountActiveAdmins } from "./userLastAdminGuard.js";
import { TEMPORARY_ROLE_PROFILE_KEYS } from "../lib/temporaryRole.js";

export async function upsertWorkspaceUsersHelper(
  records: WorkspaceUser[],
  actorRole?: string,
  loadWorkspaceUsers?: () => Promise<WorkspaceUser[]>,
  actorId?: string,
  repo?: UsersRepository,
  ip = "127.0.0.1",
): Promise<WorkspaceUser[]> {
  if (!actorRole?.trim()) {
    throw new HttpDomainError(403, "forbidden", "Actor role is required");
  }

  const parsed = bulkUpdateWorkspaceUsersSchema.parse(records);
  // Authoritative allowlist: strip credential/lifecycle fields before any merge
  // or save, so even a non-contract caller cannot inject them.
  const sanitized = parsed.map((row) =>
    sanitizeBulkUserRow(row as unknown as WorkspaceUser & Record<string, unknown>),
  );
  const tenant = requireTenant();
  const existing = await getHydratedUsers();
  const existingById = new Map<string, PersistedUser>(
    existing.map((u) => [String(u.id), u] as const),
  );

  for (const rawUpdate of sanitized) {
    const normalizedRole = normalizeAssignableRoleId(rawUpdate.role) || rawUpdate.role;
    const update = { ...rawUpdate, role: normalizedRole };
    const existingUser = existingById.get(String(rawUpdate.id));

    if (isPlatformManagedRole(update.role) && update.role !== existingUser?.role) {
      throw new HttpDomainError(
        403,
        "platform_managed_role",
        "The Super Admin role can only be assigned from the platform console",
      );
    }
    if (!existingUser) {
      throw new HttpDomainError(
        400,
        "validation_error",
        `Unknown user "${rawUpdate.id}" cannot be created via bulk update`,
      );
    }
    if (isPlatformManagedRole(existingUser.role) && update.role !== existingUser.role) {
      throw new HttpDomainError(
        403,
        "platform_managed_role",
        "This account is managed from the platform console",
      );
    }

    if (actorId && String(update.id) === String(actorId)) {
      if (update.role !== undefined && update.role !== existingUser.role) {
        throw new HttpDomainError(
          400,
          "self_role_change",
          "Use profile settings to change your own role",
        );
      }
      if (update.status !== undefined && update.status !== "active") {
        throw new HttpDomainError(
          400,
          "self_status_change",
          "Use profile settings to change your own status",
        );
      }
    }

    if (!canManageTargetUser(actorRole, existingUser.role)) {
      throw new HttpDomainError(
        403,
        "forbidden_super_admin_mutation",
        "Cannot modify a Super Admin user account",
      );
    }
    if (update.role && !canAssignRole(actorRole, update.role)) {
      throw new HttpDomainError(
        403,
        "forbidden_super_admin_assignment",
        "Only Super Admin can assign the Super Admin role",
      );
    }

    const effectiveContactId =
      update.contactId !== undefined
        ? update.contactId != null && update.contactId !== ""
          ? String(update.contactId)
          : undefined
        : existingUser.contactId != null && existingUser.contactId !== ""
          ? String(existingUser.contactId)
          : undefined;
    const roleLocked = await isFacultyDesignationRoleLocked(tenant, effectiveContactId);
    if (roleLocked && update.role !== existingUser.role) {
      throw new HttpDomainError(
        403,
        "faculty_role_locked",
        "Role is managed by faculty designations and cannot be changed manually",
      );
    }
    await assertFacultyRoleAllowed(
      tenant,
      effectiveContactId,
      roleLocked ? existingUser.role : update.role,
    );
  }

  const updatesById = new Map(
    sanitized.map((u) => {
      const normalizedRole = normalizeAssignableRoleId(u.role) || u.role;
      return [String(u.id), { ...u, role: normalizedRole }] as const;
    }),
  );

  const modifiedRows: PersistedUser[] = [];
  const revokeIds: string[] = [];
  for (const update of updatesById.values()) {
    const existingUser = existingById.get(String(update.id))!;
    // Persist ONLY the allowlisted fields plus the auth columns the writer needs.
    // Spreading the hydrated row would re-send every profile_json key — including
    // custom fields and markers the caller never touched — and the batch upsert
    // replaces `profile_json` wholesale, so a stale snapshot would clobber it.
    const mergedRow = {
      id: existingUser.id,
      name: update.name ?? existingUser.name,
      email: update.email ?? existingUser.email,
      loginEmail: existingUser.loginEmail,
      phone: update.phone,
      contactId: update.contactId ?? existingUser.contactId,
      role: update.role ?? existingUser.role,
      // Stored values for omitted fields: an omitted key must mean "leave unchanged",
      // never "reset to the column default" (BE-C04).
      ...(update.status !== undefined
        ? { status: update.status }
        : existingUser.status !== undefined
          ? { status: existingUser.status }
          : {}),
      ...(update.twoFactorEnabled !== undefined
        ? { twoFactorEnabled: update.twoFactorEnabled }
        : existingUser.twoFactorEnabled !== undefined
          ? { twoFactorEnabled: existingUser.twoFactorEnabled }
          : {}),
    } as PersistedUser;
    const roleChanged = update.role !== undefined && update.role !== existingUser.role;
    // Same rule as the single-user path: a manual role change supersedes a
    // pending temporary-role expiry instead of letting the sweep revoke it later.
    const clearedMarkers = roleChanged
      ? Object.fromEntries(TEMPORARY_ROLE_PROFILE_KEYS.map((key) => [key, null]))
      : {};
    modifiedRows.push({ ...mergedRow, ...clearedMarkers } as PersistedUser);

    const statusDeactivated =
      update.status !== undefined &&
      update.status !== "active" &&
      update.status !== existingUser.status;
    if (statusDeactivated || roleChanged) {
      revokeIds.push(String(update.id));
    }
  }

  let demotedAdmins = 0;
  let promotedAdmins = 0;
  for (const update of updatesById.values()) {
    const existingUser = existingById.get(String(update.id))!;
    const wasAdmin = isActiveAdmin(existingUser);
    const willBeAdmin = isActiveAdmin({ ...existingUser, ...update });
    if (wasAdmin && !willBeAdmin) demotedAdmins += 1;
    if (!wasAdmin && willBeAdmin) promotedAdmins += 1;
  }
  const fallbackAdminCount = existing.filter((u) => isActiveAdmin(u)).length;

  await withTenant(tenant, async (tx) => {
    if (demotedAdmins > 0) {
      const liveAdmins = await lockAndCountActiveAdmins(tx, tenant, fallbackAdminCount);
      if (liveAdmins - demotedAdmins + promotedAdmins <= 0) {
        throw new HttpDomainError(
          403,
          "last_admin_mutation",
          "Cannot demote or deactivate the last active administrator",
        );
      }
    }
    await saveUsers(modifiedRows);
    if (repo && actorId) {
      // Same transaction as the rows it describes: no bulk edit without its audit row.
      await recordUserActivityLog(
        repo,
        tenant,
        actorId,
        "update",
        `Bulk updated ${modifiedRows.length} user(s)`,
        ip,
        {
          targetUserId: modifiedRows.length === 1 ? String(modifiedRows[0]?.id) : actorId,
          changedFields: ["bulkUpdate"],
        },
        tx,
      );
    }
  });
  for (const id of revokeIds) {
    await revokeAllUserSessions(id);
    await revokeUserSessionKeys(id);
    await deleteRefreshTokensForUser(id);
  }
  await invalidateTenantRbac(tenant);
  await broadcastCollection("users");
  return loadWorkspaceUsers ? loadWorkspaceUsers() : [];
}
