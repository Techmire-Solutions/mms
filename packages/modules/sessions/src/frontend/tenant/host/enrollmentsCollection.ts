import type { Enrollment } from "@mms/contracts";
import { getSessionsHost } from "../host.js";

export const enrollmentsCollection: Record<string, unknown> = new Proxy(
  {},
  {
    get: (_target, prop: string) => getSessionsHost().enrollmentsCollection?.[prop],
  },
);

export function useEnrollmentsCollection(...args: unknown[]): Enrollment[] {
  const fn = getSessionsHost().enrollmentsCollection?.useEnrollmentsCollection;
  const result = typeof fn === "function" ? fn(...args) : [];
  return Array.isArray(result) ? (result as Enrollment[]) : [];
}

/** Query state of the cross-module enrollments collection (loading/error gating). */
export function useEnrollmentsQuery(options?: unknown): {
  isLoading?: boolean;
  isFetching?: boolean;
  isError?: boolean;
} | null {
  const fn = getSessionsHost().enrollmentsCollection?.useEnrollments;
  if (typeof fn !== "function") return null;
  return (fn(options) as { isLoading?: boolean; isFetching?: boolean; isError?: boolean }) ?? null;
}

export function invalidateEnrollmentsQueries(...args: unknown[]): void {
  const fn = getSessionsHost().invalidation?.invalidateEnrollmentsQueries;
  if (typeof fn === "function") {
    fn(...args);
  }
}
