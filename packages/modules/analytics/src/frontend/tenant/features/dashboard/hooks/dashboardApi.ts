import { apiContract } from "@mms/fe-core/api/tsRest";
import { ApiError } from "@mms/fe-core/api/client";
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
} from "@mms/contracts";

/** Sections of the composite dashboard summary (mirrors the api service's response shape). */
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
}

/**
 * Dashboard composite summary fetch.
 *
 * The configuration documents (preferences/widgets) are read and written through
 * the typed ts-rest React Query hooks in `useDashboardSetupConfig`; this module
 * intentionally holds only the plain-fetch summary reader.
 */
export async function fetchDashboardSummaryAsync(
  date?: string,
  role?: string,
  signal?: AbortSignal,
  sections?: readonly string[],
): Promise<DashboardSummaryResponse> {
  const res = await apiContract.dashboard.getSummary({
    // The server intersects this subset with the caller's readable sections;
    // callers that need the whole picture omit it.
    query: { date, role, ...(sections?.length ? { sections: sections.join(",") } : {}) },
    fetchOptions: { signal },
  });
  if (res.status === 200) {
    return (res.body as { summary: DashboardSummaryResponse }).summary;
  }
  const errorBody = res.body as { message?: string; type?: string } | undefined;
  throw new ApiError(
    res.status,
    errorBody?.message ?? `Dashboard summary request failed (${res.status})`,
    errorBody?.type,
  );
}
