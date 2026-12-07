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
const DASHBOARD_SUMMARY_SECTION_CONCURRENCY = 3;

/**
 * In-process single-flight for cold loads: concurrent requests for the same
 * tenant+date share one 10-way aggregation instead of each firing its own.
 * Entries are removed as soon as the computation settles, so failures are never
 * cached (the caller sees the real error and the next request retries).
 */
const inFlightSummaries = new Map<string, Promise<DashboardSummaryResponse>>();

/**
 * In-process single-flight per section, shared across signatures. The shell's
 * notification bell asks for a subset (students/finance/attendance) while the
 * dashboard asks for all sections at the same time; without this the overlapping
 * three sections ran twice. Keyed by tenant+date+section and removed on settle,
 * so failures are never shared.
 */
const inFlightSections = new Map<string, Promise<unknown>>();

function loadSectionOnce<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const existing = inFlightSections.get(key) as Promise<T> | undefined;
  console.error("SECTION", key, Boolean(existing));
  if (existing) return existing;
  const promise = loader().finally(() => {
    inFlightSections.delete(key);
  });
  inFlightSections.set(key, promise);
  return promise;
}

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
  /**
   * Each section runs in its own bounded read-only transaction. Ten independent
   * aggregates used to be awaited sequentially on a single connection; with a
   * concurrency of three the wall time is roughly max(chunk) instead of the sum,
   * while the pool never sees more than three dashboard connections per request.
   */
  const loaders: Record<DashboardSummarySection, () => Promise<unknown>> = {
    students: () => studentUseCases.loadStudentsCommandMetrics(),
    faculty: () => facultyUseCases.loadFacultyCommandMetrics(),
    contacts: () =>
      contactUseCases.loadContactsCommandMetrics({
        // Read-only summary path: never run/persist the full duplicate scan here.
        duplicatePairCount: "cached",
      }),
    sessions: () => loadSessionsCommandMetrics(),
    attendance: () =>
      aggregateAttendanceCommandMetrics(cleanTenant, {
        selectedDate: date,
      }),
    finance: () => loadFinanceCommandMetrics(),
    hasanat: () => loadHasanatCommandMetrics(),
    questionBank: () => loadQuestionBankCommandMetrics(),
    accounting: () => loadAccountingCommandMetrics(),
    tasks: () => tasksUseCases.getTaskMetrics(cleanTenant),
  };

  const requested = sections.filter((section) => section in loaders);
  const summary: DashboardSummaryResponse = {};
  for (let index = 0; index < requested.length; index += DASHBOARD_SUMMARY_SECTION_CONCURRENCY) {
    const chunk = requested.slice(index, index + DASHBOARD_SUMMARY_SECTION_CONCURRENCY);
    const entries = await Promise.all(
      chunk.map(async (section) => {
        const sectionKey = redisKeys.dashboardSummarySection(cleanTenant, date, section);
        const value = await loadSectionOnce(
          `${cleanTenant}:${date ?? "today"}:${section}`,
          async () => {
            const cachedSection = await redisGet(sectionKey);
            if (cachedSection) {
              try {
                return JSON.parse(cachedSection);
              } catch {
                // Corrupt section entry — recompute below.
              }
            }
            const computed = await withTenant(cleanTenant, () => loaders[section](), {
              readOnly: true,
              statementTimeoutMs: 10_000,
            });
            await redisSet(
              sectionKey,
              JSON.stringify(computed),
              DASHBOARD_SUMMARY_CACHE_TTL_SECONDS,
            );
            return computed;
          },
        );
        return [section, value] as const;
      }),
    );
    for (const [section, value] of entries) {
      (summary as Record<string, unknown>)[section] = value;
    }
  }

  await redisSet(cacheKey, JSON.stringify(summary), DASHBOARD_SUMMARY_CACHE_TTL_SECONDS);
  return summary;
}
