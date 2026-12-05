import type {
  StudentsCommandMetricsSnapshot,
  FacultyCommandMetricsSnapshot,
  ContactsCommandMetricsSnapshot,
  SessionsCommandMetricsSnapshot,
  AttendanceCommandMetricsSnapshot,
  FinanceCommandMetricsSnapshot,
  HasanatCommandMetricsSnapshot,
  QuestionBankCommandMetricsSnapshot,
  AccountingCommandMetricsSnapshot,
  TasksCommandMetricsSnapshot,
} from "@mms/contracts";
import { getRequestTenant } from "../lib/tenantContext.js";
import { withTenant } from "@mms/db/context";
import { workspaceTodayIso } from "@mms/be-core/datetime";
import { redisGet, redisSet, redisKeys } from "../lib/redis.js";
import { studentUseCases } from "@mms/mod-students/backend/use-cases";
import { facultyUseCases } from "@mms/mod-faculty/backend/use-cases";
import { contactUseCases } from "@mms/mod-contacts/backend/use-cases";
import { loadSessionsCommandMetrics } from "@mms/mod-sessions/backend/services";
import { aggregateAttendanceCommandMetrics } from "@mms/mod-attendance/backend/repository";
import { loadFinanceCommandMetrics } from "@mms/mod-billing/backend/services";
import { loadHasanatCommandMetrics } from "@mms/mod-hasanat/backend/services";
import { loadAccountingCommandMetrics } from "@mms/mod-accounting/backend/services";
import { loadQuestionBankCommandMetrics } from "@mms/mod-question-bank/backend/services";
import { tasksUseCases } from "@mms/mod-tasks/backend/use-cases";

export interface DashboardSummaryResponse {
  students?: StudentsCommandMetricsSnapshot;
  faculty?: FacultyCommandMetricsSnapshot;
  contacts?: ContactsCommandMetricsSnapshot;
  sessions?: SessionsCommandMetricsSnapshot;
  attendance?: AttendanceCommandMetricsSnapshot;
  finance?: FinanceCommandMetricsSnapshot;
  hasanat?: HasanatCommandMetricsSnapshot;
  questionBank?: QuestionBankCommandMetricsSnapshot;
  accounting?: AccountingCommandMetricsSnapshot;
  tasks?: TasksCommandMetricsSnapshot;
}

/** Section keys of the composite summary, one per tenant domain module. */
export const DASHBOARD_SUMMARY_SECTIONS = [
  "students",
  "faculty",
  "contacts",
  "sessions",
  "attendance",
  "finance",
  "hasanat",
  "questionBank",
  "accounting",
  "tasks",
] as const;

export type DashboardSummarySection = (typeof DASHBOARD_SUMMARY_SECTIONS)[number];

/**
 * Aggregates high-frequency command metrics across tenant domains in a single
 * read-only transaction with statement timeout safety. The result is cached in
 * Redis (keyed by tenant + date) for a short TTL so repeated dashboard loads
 * within the window skip the 9-way aggregation. The frontend already treats the
 * summary as fresh for 30s, so a 30s server cache adds no additional visible
 * staleness while cutting redundant aggregation work.
 */
const DASHBOARD_SUMMARY_CACHE_TTL_SECONDS = 30;

/**
 * In-process single-flight for cold loads: concurrent requests for the same
 * tenant+date share one 10-way aggregation instead of each firing its own.
 * Entries are removed as soon as the computation settles, so failures are never
 * cached (the caller sees the real error and the next request retries).
 */
const inFlightSummaries = new Map<string, Promise<DashboardSummaryResponse>>();

export async function loadDashboardSummary(
  date?: string,
  sections: readonly DashboardSummarySection[] = DASHBOARD_SUMMARY_SECTIONS,
): Promise<DashboardSummaryResponse> {
  const tenant = getRequestTenant();
  if (!tenant) return {};

  const cleanTenant = tenant.trim().toLowerCase();
  // Deterministic, deduped order so equal section sets share one cache entry. The
  // full set keeps the original un-suffixed key, so an admin cold load still warms
  // the cache every restricted role can reuse via its own subset key below.
  const requested = [...new Set(sections)].sort();
  const signature =
    requested.length === DASHBOARD_SUMMARY_SECTIONS.length ? undefined : requested.join(".");
  // Normalize an omitted date to the workspace's "today" so a no-date request and an
  // explicit-today request share one cache entry. The FE always sends an explicit
  // date, but the contract permits an omitted one.
  const normalizedDate = date ?? (await workspaceTodayIso(cleanTenant));
  const cacheKey = redisKeys.dashboardSummary(cleanTenant, normalizedDate, signature);

  const cached = await redisGet(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached) as DashboardSummaryResponse;
    } catch {
      // Corrupt/partial cache entry — recompute below.
    }
  }

  const inFlight = inFlightSummaries.get(cacheKey);
  if (inFlight) return inFlight;

  const computation = computeDashboardSummary(cleanTenant, normalizedDate, cacheKey, requested);
  inFlightSummaries.set(cacheKey, computation);
  try {
    return await computation;
  } finally {
    inFlightSummaries.delete(cacheKey);
  }
}

async function computeDashboardSummary(
  cleanTenant: string,
  date: string | undefined,
  cacheKey: string,
  sections: readonly DashboardSummarySection[],
): Promise<DashboardSummaryResponse> {
  const result = await withTenant(
    cleanTenant,
    async () => {
      // Compute only the sections the caller may read. The pre-filtered section set
      // is already threaded into the cache key (see `loadDashboardSummary`), so a
      // restricted reader can neither observe nor warm a cache entry containing a
      // section another role computed.
      const summary: DashboardSummaryResponse = {};
      if (sections.includes("students")) {
        summary.students = await studentUseCases.loadStudentsCommandMetrics();
      }
      if (sections.includes("faculty")) {
        summary.faculty = await facultyUseCases.loadFacultyCommandMetrics();
      }
      if (sections.includes("contacts")) {
        summary.contacts = await contactUseCases.loadContactsCommandMetrics();
      }
      if (sections.includes("sessions")) {
        summary.sessions = await loadSessionsCommandMetrics();
      }
      if (sections.includes("attendance")) {
        summary.attendance = await aggregateAttendanceCommandMetrics(cleanTenant, {
          selectedDate: date,
        });
      }
      if (sections.includes("finance")) {
        summary.finance = await loadFinanceCommandMetrics();
      }
      if (sections.includes("hasanat")) {
        summary.hasanat = await loadHasanatCommandMetrics();
      }
      if (sections.includes("questionBank")) {
        summary.questionBank = await loadQuestionBankCommandMetrics();
      }
      if (sections.includes("accounting")) {
        summary.accounting = await loadAccountingCommandMetrics();
      }
      if (sections.includes("tasks")) {
        summary.tasks = await tasksUseCases.getTaskMetrics(cleanTenant);
      }
      return summary;
    },
    { readOnly: true, statementTimeoutMs: 10000 },
  );

  await redisSet(cacheKey, JSON.stringify(result), DASHBOARD_SUMMARY_CACHE_TTL_SECONDS);
  return result;
}
