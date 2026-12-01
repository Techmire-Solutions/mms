import { getAnalyticsHost } from "../host.js";

export function useBrandPalette(...args: any[]): any {
  return getAnalyticsHost().useBrandPalette(...args);
}
