import { getAnalyticsHost, type HostModulePermissions, type HostPermissions } from "../host.js";

export function usePermissions(...args: any[]): HostPermissions {
  return getAnalyticsHost().usePermissions(...args);
}

export function useModulePermissions(...args: any[]): HostModulePermissions {
  return getAnalyticsHost().useModulePermissions(...args);
}
