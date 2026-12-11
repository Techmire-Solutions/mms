import type { QueryClient } from "@tanstack/react-query";
import { SESSIONS_QUERY_KEY } from "@mms/fe-core/lib/sessionQueryKeys";
import { invalidateSessionsQueries } from "@mms/mod-sessions/frontend/tenant/hooks/invalidateSessionsQueries";
import { invalidateEnrollmentsQueries } from "@mms/mod-enrollments/frontend/tenant/hooks/invalidateEnrollmentsQueries";
import { invalidateFinanceQueries } from "@mms/mod-billing/frontend/tenant/hooks/invalidateFinanceQueries";
import {
  ADMISSIONS_QUERY_KEY,
  PUBLIC_REGISTRATION_QUERY_KEY,
} from "@mms/mod-sessions/frontend/tenant/hooks/registrationQueries";
import { ENROLLMENT_PLACEMENTS_QUERY_KEY } from "@mms/mod-enrollments/frontend/tenant/host/enrollmentOperationsQueries";
import { DASHBOARD_SUMMARY_QUERY_KEY_ROOT } from "@mms/fe-core/query/dashboardQueryKeys";
import { DYNAMIC_WIDGET_AGGREGATES_QUERY_KEY } from "@mms/fe-core/query/dynamicWidgetAggregatesQueryKey";
import { STUDENTS_QUERY_KEY } from "@mms/mod-students/frontend/tenant/hooks/studentsQueryKeys";
import { invalidateStudentsQueriesFromAnyRoute } from "@/lib/query/invalidateStudentsQueries";
import { invalidateContactsQueries } from "@/tenant/hooks/collections/contacts";

/** Enrollment list/detail/metrics/widgets — the shape `invalidateEnrollmentsQueries` covers. */
const ENROLLMENTS_QUERY_KEY = ["enrollments"] as const;

export interface EnrollmentImpactOptions {
  /** Enrollment list/detail/metrics/widgets/report caches (default true). */
  enrollments?: boolean;
  /** Student directory + `enrolledSessions` (schedule) caches (default true). */
  students?: boolean;
  /** Session list/detail + class/section seat counts and rosters (default true). */
  sessions?: boolean;
  /** Placement history of the affected enrollment (default false). */
  placements?: boolean;
  /** Invoices cancelled/reviewed by a withdrawal (default false). */
  finance?: boolean;
  /** Admissions list/metrics/waitlist offers (default false). */
  admissions?: boolean;
  /** Dashboard summary + dynamic report widgets (default true). */
  dashboard?: boolean;
}

/**
 * Fan-out for an enrollment write, owned by the app rather than by a module host.
 *
 * Host bridges are route-scoped (the per-route host split): an `/enrollments`-first session
 * never mounts the students/sessions hosts, so resolving them from inside a mutation's
 * `onSuccess` threw `Students host is not configured` after the write had already committed —
 * `mutateAsync` rejected and the enrollment wizard stayed open.
 *
 * The keys are static module constants and Contacts goes through the globally mounted app
 * bridge, so this is safe on every route. The realtime dispatcher already refreshes the same
 * families when an `enrollments` event arrives; local mutations must do it too, or seat counts
 * and student schedules stay stale until a manual reload.
 */
export function invalidateEnrollmentImpacts(
  queryClient: QueryClient,
  options: EnrollmentImpactOptions = {},
): void {
  const {
    enrollments = true,
    students = true,
    sessions = true,
    placements = false,
    finance = false,
    admissions = false,
    dashboard = true,
  } = options;

  if (enrollments) invalidateEnrollmentsQueries(queryClient);
  if (students) invalidateStudentsQueriesFromAnyRoute(queryClient);
  if (sessions) invalidateSessionsQueries(queryClient);
  if (placements) void queryClient.invalidateQueries({ queryKey: ENROLLMENT_PLACEMENTS_QUERY_KEY });
  if (finance) invalidateFinanceQueries(queryClient);
  if (admissions) {
    void queryClient.invalidateQueries({ queryKey: ADMISSIONS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: PUBLIC_REGISTRATION_QUERY_KEY });
  }
  if (dashboard) {
    void queryClient.invalidateQueries({ queryKey: DASHBOARD_SUMMARY_QUERY_KEY_ROOT });
    void queryClient.invalidateQueries({ queryKey: DYNAMIC_WIDGET_AGGREGATES_QUERY_KEY });
  }
}

/** Re-exported so callers can assert the invalidation target without importing the module. */
export const ENROLLMENT_IMPACT_QUERY_KEYS = {
  enrollments: ENROLLMENTS_QUERY_KEY,
  sessions: SESSIONS_QUERY_KEY,
  students: STUDENTS_QUERY_KEY,
} as const;

export { invalidateContactsQueries };
