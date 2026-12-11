import { getIamHost } from "../host.js";

/** Saves the RBAC catalog (`workspaceRoles`) — the write the Roles editor owns. */
export function useUserWorkspaceRolesMutation(...args: any[]): any {
  return (getIamHost() as any).useUserWorkspaceRolesMutation(...args);
}
