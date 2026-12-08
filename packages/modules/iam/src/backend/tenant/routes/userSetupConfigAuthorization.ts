import {
  DEFAULT_USERS_SETTINGS,
  USERS_MODULE_MANIFEST,
  canAccessRolesAndPermissions,
  normalizeWorkspaceRoles,
  type WorkspaceRole,
  type User,
} from "@mms/contracts";
import { userHasPermission } from "@mms/be-core/rbac";
import { loadUserModulePreferences } from "../services/userPreferencesService.js";

function canonicalizeRoles(roles: WorkspaceRole[]): string {
  const normalized = [...roles]
    .map((role) => {
      const sortedPerms = Object.fromEntries(
        Object.entries(role.permissions ?? {})
          .filter(([, actions]) => Array.isArray(actions) && actions.length > 0)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([modKey, actions]) => [modKey, [...new Set(actions as string[])].sort()]),
      );
      return {
        id: role.id,
        customLabel: role.customLabel ?? null,
        customDescription: role.customDescription ?? null,
        isSystem: Boolean(role.isSystem),
        permissions: sortedPerms,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify(normalized);
}

/**
 * Authorizes a users-preferences write.
 *
 * Two fields are privilege- or policy-bearing and may only change with
 * admin/super_admin authority:
 * - `workspaceRoles` — the RBAC catalog (granting it is privilege escalation).
 * - `requireEmailVerification` — enforced at sign-in (`authService`), so turning it
 *   off weakens authentication for every unverified account in the workspace.
 *
 * A non-admin holding `settings.global.write` may still save the remaining
 * preferences (e.g. the default view layout) as long as the guarded fields they
 * send match what is already persisted.
 */
export async function canWriteUserPreferences(user: User, body: unknown): Promise<boolean> {
  if (!userHasPermission(user, USERS_MODULE_MANIFEST.permissions.setupWrite)) return false;

  const raw = (body ?? {}) as {
    workspaceRoles?: unknown;
    requireEmailVerification?: unknown;
  };
  const touchesRoles = raw.workspaceRoles !== undefined;
  const touchesVerification = raw.requireEmailVerification !== undefined;
  if (!touchesRoles && !touchesVerification) return true;
  if (canAccessRolesAndPermissions(user.role)) return true;

  const existing = await loadUserModulePreferences();

  if (touchesVerification) {
    if (typeof raw.requireEmailVerification !== "boolean") return false;
    const current =
      existing?.requireEmailVerification ?? DEFAULT_USERS_SETTINGS.requireEmailVerification;
    if (raw.requireEmailVerification !== current) return false;
  }

  if (touchesRoles) {
    if (!Array.isArray(raw.workspaceRoles)) return false;
    // Compare raw normalized input against persisted catalog (WITHOUT masking super_admin,
    // so non-admin tampering with super_admin permissions is rejected instead of silently overwritten).
    const incoming = normalizeWorkspaceRoles(raw.workspaceRoles) ?? [];
    const current = existing?.workspaceRoles ?? [];
    if (canonicalizeRoles(incoming) !== canonicalizeRoles(current)) return false;
  }

  return true;
}
