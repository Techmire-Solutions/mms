import { useCallback, useMemo } from "react";
import {
  canAccessRolesAndPermissions as sharedCanAccessRoles,
  canAssignRole as sharedCanAssignRole,
  canManageRole as sharedCanManageRole,
  canManageTargetUser as sharedCanManageUser,
  getPermissionsForRole,
  hasAllPermissions,
  hasAnyPermission,
  isAdminRole,
  isSuperAdminRole,
  roleHasPermission,
  type Permission,
  type WorkspaceRole,
} from "@mms/contracts";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useWorkspaceRoles } from "@/tenant/hooks/useWorkspaceRoles";

export interface UsePermissionsResult {
  role: string | undefined;
  can: (permission: Permission) => boolean;
  canAny: (...permissions: readonly Permission[]) => boolean;
  canAll: (...permissions: readonly Permission[]) => boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  canAccessRolesAndPermissions: boolean;
  canManageRole: (targetRoleOrId: WorkspaceRole | string | undefined) => boolean;
  canAssignRole: (roleToAssign: string | undefined) => boolean;
  canManageUser: (targetUserRole: string | undefined) => boolean;
  permissions: readonly Permission[];
}

/** Centralised RBAC hook — delegates to `@mms/contracts` dynamic role matrix and governance helpers. */
export function usePermissions(): UsePermissionsResult {
  const { user } = useAuth();
  const workspaceRoles = useWorkspaceRoles();
  const role = user?.role;

  const can = useCallback(
    (permission: Permission) => roleHasPermission(role, permission, workspaceRoles),
    [role, workspaceRoles],
  );

  const canAny = useCallback(
    (...permissions: readonly Permission[]) => hasAnyPermission(role, permissions, workspaceRoles),
    [role, workspaceRoles],
  );

  const canAll = useCallback(
    (...permissions: readonly Permission[]) => hasAllPermissions(role, permissions, workspaceRoles),
    [role, workspaceRoles],
  );

  const permissions = useMemo(
    () => getPermissionsForRole(role, workspaceRoles),
    [role, workspaceRoles],
  );

  const isSuperAdmin = useMemo(() => isSuperAdminRole(role), [role]);

  const isAdmin = useMemo(() => {
    return isSuperAdminRole(role) || isAdminRole(role) || can("users.manage");
  }, [role, can]);

  const canAccessRoles = useMemo(() => sharedCanAccessRoles(role), [role]);

  const canManageRole = useCallback(
    (targetRoleOrId: WorkspaceRole | string | undefined) =>
      sharedCanManageRole(role, targetRoleOrId),
    [role],
  );

  // Creating/inviting a user always assigns a role, so the control needs the
  // capability the backend requires for that route (`users.manage`) *and* the
  // authority to assign a role at all. Deriving it from the role slug alone hid
  // the controls from custom roles the API would accept.
  const canAssignAnyRole = useMemo(
    () => can("users.manage") && sharedCanAccessRoles(role),
    [can, role],
  );
  const canAssignRole = useCallback(
    (roleToAssign: string | undefined) =>
      canAssignAnyRole && sharedCanAssignRole(role, roleToAssign),
    [canAssignAnyRole, role],
  );

  const canManageUser = useCallback(
    (targetUserRole: string | undefined) => sharedCanManageUser(role, targetUserRole),
    [role],
  );

  return {
    role,
    can,
    canAny,
    canAll,
    isSuperAdmin,
    isAdmin,
    canAccessRolesAndPermissions: canAccessRoles,
    canManageRole,
    canAssignRole,
    canManageUser,
    permissions,
  };
}

export interface ModulePermissionsManifest {
  permissions: {
    read?: Permission;
    write?: Permission;
    manage?: Permission;
    delete?: Permission;
    export?: Permission;
    reports?: Permission;
    setupView?: Permission;
    setupWrite?: Permission;
    overrideLock?: Permission;
    clearLogs?: Permission;
    restoreLogs?: Permission;
  };
}

export interface UseModulePermissionsResult {
  canRead: boolean;
  canWrite: boolean;
  canManage: boolean;
  canDelete: boolean;
  canExport: boolean;
  canReports: boolean;
  canViewSetup: boolean;
  canEditSetup: boolean;
  canOverrideLock: boolean;
  canClearLogs: boolean;
  canRestoreLogs: boolean;
}

/** Resolves all standard tier & action permissions for a module manifest (Rule 11 / DRY). */
export function useModulePermissions(
  manifest: ModulePermissionsManifest,
): UseModulePermissionsResult {
  const { can } = usePermissions();
  const p = manifest.permissions;

  return {
    canRead: p.read ? can(p.read) : false,
    canWrite: p.write ? can(p.write) : false,
    canManage: p.manage ? can(p.manage) : false,
    canDelete: p.delete ? can(p.delete) : false,
    canExport: p.export ? can(p.export) : false,
    canReports: p.reports ? can(p.reports) : false,
    canViewSetup: p.setupView
      ? can(p.setupView) || (p.setupWrite ? can(p.setupWrite) : false)
      : false,
    canEditSetup: p.setupWrite ? can(p.setupWrite) : false,
    canOverrideLock: p.overrideLock ? can(p.overrideLock) : false,
    canClearLogs: p.clearLogs ? can(p.clearLogs) : false,
    canRestoreLogs: p.restoreLogs ? can(p.restoreLogs) : false,
  };
}
