import type { UsersRepository } from "../repository/usersRepository.js";
import { requireTenant } from "@mms/be-core/http";
import { withTenant } from "@mms/db/context";
import { broadcastCollection } from "@mms/be-core/realtime";
import { revokeAllUserSessions, revokeUserSessionKeys } from "@mms/be-core/auth/sessionRevocation";
import {
  deleteRefreshTokensForUser,
  invalidateTenantRbac,
  isFacultyDesignationRoleLocked,
  loadContactsByIds,
} from "../deps.js";
import { HttpDomainError } from "@mms/be-core/http/errors";
import {
  type WorkspaceUser,
  type EditWorkspaceUserInput,
  createContactLookupMap,
  hydrateWorkspaceUserProfile,
  normalizeAssignableRoleId,
  normalizeWorkspaceUser,
  canAssignRole,
  canManageTargetUser,
  isAdminRole,
  isPlatformManagedRole,
  isSuperAdminRole,
} from "@mms/contracts";
import { recordUserActivityLog } from "./userActivityLogUseCases.js";
import { assertFacultyRoleAllowed } from "./userCreationUseCases.js";
import { assertNotLastActiveAdmin } from "./userLastAdminGuard.js";
import { resolveUserCustomFieldValues } from "../lib/userCustomFieldValues.js";
import { resolveTemporaryGrantPatch } from "../lib/temporaryRole.js";

export { upsertWorkspaceUsersHelper } from "./userBulkMutationUseCases.js";

export async function deleteUserByIdHelper(
  repo: UsersRepository,
  id: string,
  deletedBy: string,
  actorRole?: string,
  ip = "127.0.0.1",
): Promise<boolean> {
  if (!actorRole?.trim()) {
    throw new HttpDomainError(403, "forbidden", "Actor role is required");
  }
  if (id === deletedBy) {
    throw new HttpDomainError(400, "self_delete", "Cannot delete your own account");
  }
  const tenant = requireTenant();
  const existing = await repo.findTenantUserRowById(tenant, id);
  if (!existing || existing.deletedAt) return false;

  if (!canManageTargetUser(actorRole, existing.role)) {
    throw new HttpDomainError(
      403,
      "forbidden_super_admin_deletion",
      "Cannot delete a Super Admin user account",
    );
  }

  // Serialize last-active-admin check + soft-delete under pg_advisory_xact_lock.
  // The audit row enlists in the same transaction: a failed audit write rolls the
  // deletion back instead of leaving it unlogged.
  const ok = await withTenant(tenant, async (tx) => {
    await assertNotLastActiveAdmin(existing, "last_admin_delete", { tx, tenant });
    const deleted = await repo.softDeleteTenantUserRow(tenant, id, deletedBy);
    if (deleted) {
      await recordUserActivityLog(
        repo,
        tenant,
        deletedBy,
        "delete",
        `Deleted user ${existing.name || id}`,
        ip,
        { targetUserId: id, changedFields: ["deletedAt"] },
        tx,
      );
    }
    return deleted;
  });
  if (ok) {
    await deleteRefreshTokensForUser(id);
    await invalidateTenantRbac(tenant);
    await broadcastCollection("users");
  }
  return ok;
}

export async function updateWorkspaceUserHelper(
  repo: UsersRepository,
  id: string,
  input: Partial<EditWorkspaceUserInput> & Record<string, unknown>,
  actorId: string,
  actorRole?: string,
  ip = "127.0.0.1",
  _loadWorkspaceUsers?: () => Promise<WorkspaceUser[]>,
): Promise<WorkspaceUser> {
  if (!actorRole?.trim()) {
    throw new HttpDomainError(403, "forbidden", "Actor role is required");
  }
  const tenant = requireTenant();
  const existingRow = await repo.findTenantUserRowById(tenant, id);
  if (!existingRow || existingRow.deletedAt) {
    throw new HttpDomainError(404, "not_found", "User not found");
  }

  if (input.role !== undefined) {
    input = { ...input, role: normalizeAssignableRoleId(input.role) || input.role };
  }

  if (String(id) === String(actorId)) {
    if (input.role !== undefined && input.role !== existingRow.role) {
      throw new HttpDomainError(
        400,
        "self_role_change",
        "Use profile settings to change your own role",
      );
    }
    if (input.status !== undefined && input.status !== "active") {
      throw new HttpDomainError(
        400,
        "self_status_change",
        "Use profile settings to change your own status",
      );
    }
  }

  if (!canManageTargetUser(actorRole, existingRow.role)) {
    throw new HttpDomainError(
      403,
      "forbidden_super_admin_mutation",
      "Cannot modify a Super Admin user account",
    );
  }

  if (input.role !== undefined && input.role !== existingRow.role) {
    if (isPlatformManagedRole(input.role) || isPlatformManagedRole(existingRow.role)) {
      throw new HttpDomainError(
        403,
        "platform_managed_role",
        "The Super Admin role is managed from the platform console",
      );
    }
  }
  if (input.role && input.role !== existingRow.role && !canAssignRole(actorRole, input.role)) {
    throw new HttpDomainError(
      403,
      "forbidden_super_admin_assignment",
      "Only Super Admin can assign the Super Admin role",
    );
  }

  const removesActiveAdmin =
    (input.role !== undefined && !isAdminRole(input.role) && !isSuperAdminRole(input.role)) ||
    (input.status !== undefined && input.status !== "active");

  if (input.contactId !== undefined && input.contactId !== null && input.contactId !== "") {
    const contacts = await loadContactsByIds([String(input.contactId)]);
    const contact = contacts[0];
    if (!contact || contact.deletedAt) {
      throw new HttpDomainError(
        400,
        "validation_error",
        "Selected contact was not found or is archived",
      );
    }
  }

  const rawCid = input.contactId !== undefined ? input.contactId : existingRow.contactId;
  const effectiveContactId = rawCid != null && rawCid !== "" ? String(rawCid) : undefined;

  const roleLocked = await isFacultyDesignationRoleLocked(tenant, effectiveContactId);
  if (roleLocked && input.role !== undefined && input.role !== existingRow.role) {
    throw new HttpDomainError(
      403,
      "faculty_role_locked",
      "Role is managed by faculty designations and cannot be changed manually",
    );
  }

  await assertFacultyRoleAllowed(
    tenant,
    effectiveContactId,
    roleLocked ? existingRow.role : (input.role ?? existingRow.role),
  );

  const profilePatch: Record<string, unknown> = {};
  if (input.role !== undefined && !roleLocked) {
    profilePatch.roleSource = "manual";
  }
  if (roleLocked) {
    profilePatch.roleSource = "faculty_designations";
  }
  // Temporary grants: persist the marker AND the role to fall back to, so the
  // expiry sweep demotes instead of suspending. A manual role change supersedes a
  // pending expiry — keeping the marker would let the sweep revoke the new role.
  Object.assign(
    profilePatch,
    resolveTemporaryGrantPatch({
      temporaryRole: (input as { temporaryRole?: unknown }).temporaryRole,
      roleExpiry: (input as { roleExpiry?: unknown }).roleExpiry,
      nextRole: input.role,
      currentRole: existingRow.role,
      roleLocked,
    }),
  );
  if (input.status !== undefined) profilePatch.status = input.status;
  if (input.twoFactorEnabled !== undefined) profilePatch.twoFactorEnabled = input.twoFactorEnabled;
  // Setup custom fields are validated against the tenant field registry; `null`
  // clears a stored value. Reserved auth/lifecycle keys are rejected upstream, so
  // this merge cannot override `roleSource`/`status`/`twoFactorEnabled`.
  Object.assign(
    profilePatch,
    await resolveUserCustomFieldValues((input as { customFields?: unknown }).customFields),
  );

  const rawExpected = (input as { expectedUpdatedAt?: unknown }).expectedUpdatedAt;
  const expectedUpdatedAt =
    typeof rawExpected === "string" || rawExpected instanceof Date ? rawExpected : undefined;

  const changedFields = Object.keys(input).filter(
    (k) => input[k] !== undefined && k !== "expectedUpdatedAt",
  );
  const updateRes = await withTenant(tenant, async (tx) => {
    if (removesActiveAdmin) {
      await assertNotLastActiveAdmin(existingRow, "last_admin_mutation", { tx, tenant });
    }
    const res = await repo.updateTenantUserRowById(
      tenant,
      id,
      {
        ...(input.contactId !== undefined
          ? {
              contactId:
                input.contactId != null && input.contactId !== "" ? String(input.contactId) : null,
            }
          : {}),
        ...(input.role !== undefined && !roleLocked ? { role: input.role } : {}),
        ...(Object.keys(profilePatch).length > 0 ? { profilePatch } : {}),
      },
      expectedUpdatedAt !== undefined ? { expectedUpdatedAt } : undefined,
    );
    if (res.status === "updated") {
      await recordUserActivityLog(
        repo,
        tenant,
        actorId,
        "update",
        `Updated user ${res.row?.name || existingRow.name || id}`,
        ip,
        { targetUserId: id, changedFields },
        tx,
      );
    }
    return res;
  });

  if (updateRes.status === "conflict") {
    throw new HttpDomainError(
      409,
      "conflict",
      "User was modified by another user. Reload and try again.",
    );
  }
  if (updateRes.status === "not_found") {
    throw new HttpDomainError(404, "not_found", "User not found");
  }

  const statusDeactivated =
    input.status !== undefined && input.status !== "active" && input.status !== existingRow.status;
  const roleChanged = input.role !== undefined && !roleLocked && input.role !== existingRow.role;
  if (statusDeactivated || roleChanged) {
    await revokeAllUserSessions(id);
    await revokeUserSessionKeys(id);
    await deleteRefreshTokensForUser(id);
  }

  await invalidateTenantRbac(tenant);
  await broadcastCollection("users");

  const updatedRow = updateRes.row ?? existingRow;
  if (updatedRow.contactId != null && updatedRow.contactId !== "") {
    const contacts = await loadContactsByIds([String(updatedRow.contactId)]);
    const contactMap = createContactLookupMap(contacts);
    return normalizeWorkspaceUser(
      hydrateWorkspaceUserProfile(updatedRow, contactMap) as Partial<WorkspaceUser>,
    );
  }
  return normalizeWorkspaceUser(updatedRow);
}
