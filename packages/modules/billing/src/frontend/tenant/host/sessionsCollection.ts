import type { Session } from "@mms/contracts";
import { useFinanceHostValue } from "../host.js";

export function useSessionsCollection(...args: unknown[]): Session[] {
  const fn = useFinanceHostValue().sessionsCollection?.useSessionsCollection;
  const result = typeof fn === "function" ? fn(...args) : [];
  return Array.isArray(result) ? (result as Session[]) : [];
}

/** Query state of the cross-module sessions list (loading/error affordance in pickers). */
export function useSessionsQuery(options?: unknown): {
  isLoading?: boolean;
  isError?: boolean;
} | null {
  const fn = useFinanceHostValue().sessionsCollection?.useSessions;
  if (typeof fn !== "function") return null;
  return (fn(options) as { isLoading?: boolean; isError?: boolean }) ?? null;
}
