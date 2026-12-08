import type { Permission, WorkspaceRole } from "@mms/contracts";
import { getIamHost } from "../host.js";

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

export interface IamPermissionsResult {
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

export interface IamModulePermissionsResult {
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

export function usePermissions(): IamPermissionsResult {
  return (getIamHost().usePermissions as () => IamPermissionsResult)();
}

export function useModulePermissions(
  manifest: ModulePermissionsManifest,
): IamModulePermissionsResult {
  return (
    getIamHost().useModulePermissions as (
      m: ModulePermissionsManifest,
    ) => IamModulePermissionsResult
  )(manifest);
}
