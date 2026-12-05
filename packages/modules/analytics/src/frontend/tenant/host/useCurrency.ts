import { getAnalyticsHost, type HostFinanceCurrency } from "../host.js";

export function useCurrency(...args: any[]): any {
  return getAnalyticsHost().useCurrency(...args);
}

export function useFinanceCurrency(...args: any[]): HostFinanceCurrency {
  return getAnalyticsHost().useFinanceCurrency(...args);
}
