import { useCallback } from "react";
import { normalizeUserModulePreferences, type WorkspaceRole } from "@mms/contracts";
import {
  useComposedUsersSettings,
  useUserPreferencesMutation,
} from "@/tenant/hooks/collections/users";

/**
 * Saves the RBAC catalog (`workspaceRoles`) — the write the Roles & Permissions editor owns.
 *
 * Preferences saves deliberately strip `workspaceRoles` (see `useUsersConfig`): a non-admin
 * settings holder must never ship the privilege-bearing field. That left the catalog with no
 * writer, so every created/edited role was dropped on reload. This writer sends the catalog —
 * with the current non-privileged preferences carried forward, because the server normalizes an
 * omitted field to its default — through the same endpoint, which accepts a catalog change only
 * from an admin (`canAccessRolesAndPermissions`).
 */
export function useUserWorkspaceRolesMutation(): (roles: WorkspaceRole[]) => Promise<void> {
  const mutation = useUserPreferencesMutation();
  const settings = useComposedUsersSettings();

  return useCallback(
    async (roles: WorkspaceRole[]) => {
      const current = normalizeUserModulePreferences(settings);
      await mutation.mutateAsync({
        requireEmailVerification: current.requireEmailVerification,
        defaultViewLayout: current.defaultViewLayout,
        workspaceRoles: roles,
        ...(current.updatedAt ? { updatedAt: current.updatedAt } : {}),
      });
    },
    [mutation, settings],
  );
}
