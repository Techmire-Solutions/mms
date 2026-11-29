import { getAnalyticsHost } from "../host.js";

export function useIsAdminViewer(...args: any[]): boolean {
  return getAnalyticsHost().useIsAdminViewer(...args);
}
