import {
  FACULTY_MODULE_MANIFEST,
  type Faculty,
  type FacultyDuplicateCheckInput,
  type FacultyDuplicateReason,
  type FacultyRecord,
  type FacultyCommandMetricsSnapshot,
} from "@mms/contracts";
import { serverMetricsQueryOptions, useServerMetrics } from "@mms/fe-core/hooks";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useTranslation } from "@mms/fe-core/i18n";

import { apiContract } from "@mms/fe-core/api/tsRest";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { uniqueRegistryIds } from "@mms/fe-core/lib/registryResolve";
import {
  FACULTY_QUERY_KEY,
  type FacultyNextEmployeeIdParams,
  type FacultyWidgetAggregateWidgetInput,
} from "./facultyQueryKeys";
import {
  type FacultyListPageResult,
  type FacultyPaginatedParams,
} from "./facultyListQueryBuilders";

export type {
  FacultyListPageResult,
  FacultyPaginatedParams,
  FacultyNextEmployeeIdParams,
  FacultyWidgetAggregateWidgetInput,
};

export function facultyCommandMetricsQueryOptions() {
  return serverMetricsQueryOptions<FacultyCommandMetricsSnapshot>({
    moduleId: FACULTY_MODULE_MANIFEST.moduleId,
    apiPath: FACULTY_MODULE_MANIFEST.restBasePath,
  });
}

/** Fetches all pages matching Work filters for export (parity with Students §8). */
export async function fetchAllFacultyForQuery(
  params: Omit<FacultyPaginatedParams, "page" | "enabled">,
  onProgress?: (fetched: number, total: number) => void,
  messages?: { exportLimitExceeded: string },
): Promise<FacultyRecord[]> {
  const limit = FACULTY_MODULE_MANIFEST.maxPageSize;
  const all: FacultyRecord[] = [];
  let page = 1;
  let total = 0;

  for (;;) {
    const response = await apiContract.faculty.list({
      query: { ...params, page, limit },
    });
    const facultyPage = response.body as FacultyListPageResult;
    const items = (facultyPage.faculty ?? []) as FacultyRecord[];
    all.push(...items);
    total = facultyPage.total;
    onProgress?.(all.length, total);
    if (!facultyPage.hasMore) break;
    if (page >= 200) {
      throw new Error(
        messages?.exportLimitExceeded ??
          "Faculty export exceeds the 100,000-record safety limit; narrow the filters.",
      );
    }
    page += 1;
  }

  return all;
}

/**
 * Fetches the complete Faculty directory for selectors outside the Faculty module
 * (for example the class-level teacher/assistant/volunteer picker). The paginated Work
 * query only loads one page; this follows `hasMore` through every page and shares the
 * `FACULTY_QUERY_KEY` prefix so faculty mutations invalidate it.
 */
export function useFacultyDirectory(status?: "active" | "inactive" | "all", enabled = true) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [...FACULTY_QUERY_KEY, "directory", status ?? "active"] as const,
    queryFn: () =>
      fetchAllFacultyForQuery({
        ...(status && status !== "all" ? { status } : {}),
      }),
    enabled: isAuthenticated && enabled,
    staleTime: 30_000,
    // A class form opened beside the Faculty module must see newly added/renamed faculty on return.
    refetchOnWindowFocus: "always",
  });
}

export function useFacultyLinkedContactIds(excludeId?: string, enabled = true) {
  const { isAuthenticated } = useAuth();
  const { t } = useTranslation();

  return useQuery({
    queryKey: [...FACULTY_QUERY_KEY, "linked-contact-ids", excludeId ?? ""] as const,
    queryFn: async ({ signal }) => {
      const res = await apiContract.faculty.linkedContactIds({
        query: { excludeId },
        fetchOptions: { signal },
      });
      assertContractOk(res, t("faculty.errors.loadLinkedContactIds"));
      const body = res.body as { contactIds?: Array<string | number> } | undefined;
      return body?.contactIds ?? [];
    },
    enabled: isAuthenticated && enabled,
    staleTime: 30_000,
  });
}

/** Resolve faculty members by id — shared by {@link useFacultyByIds} and imperative `fetchQuery` callers. */
export function facultyResolveQueryOptions(ids: (string | number | null | undefined)[]) {
  const normalized = uniqueRegistryIds(ids);
  return queryOptions({
    queryKey: [...FACULTY_QUERY_KEY, "resolve", normalized.join(",")] as const,
    queryFn: async ({ signal }) => {
      const res = await apiContract.faculty.resolve({
        body: { ids: normalized },
        fetchOptions: { signal },
      });
      const body = res.body as { faculty?: Faculty[] } | null;
      return body?.faculty;
    },
    enabled: normalized.length > 0,
    staleTime: 30_000,
  });
}

export function useFacultyByIds(ids: (string | number | null | undefined)[]) {
  const { isAuthenticated } = useAuth();
  const options = facultyResolveQueryOptions(ids);
  return useQuery({ ...options, enabled: isAuthenticated && options.enabled === true });
}

export function useFacultyNextEmployeeId(params: FacultyNextEmployeeIdParams = {}) {
  const { isAuthenticated } = useAuth();
  const { t } = useTranslation();
  const enabled = params.enabled ?? true;

  return useQuery({
    queryKey: [...FACULTY_QUERY_KEY, "next-employee-id", params] as const,
    queryFn: async ({ signal }) => {
      const res = await apiContract.faculty.nextEmployeeId({
        query: {
          prefix: params.prefix,
          template: params.template,
          digits: params.digits,
          startSeq: params.startSeq,
          restartAnnually: params.restartAnnually,
        },
        fetchOptions: { signal },
      });
      assertContractOk(res, t("faculty.errors.loadNextEmployeeId"));
      const body = res.body as { employeeId?: string } | undefined;
      return typeof body?.employeeId === "string" ? body.employeeId : "";
    },
    enabled: isAuthenticated && enabled,
    staleTime: 15_000,
  });
}

/** Server-authoritative active duplicate probe (contact / employeeId) before save. */
export async function checkFacultyRegistrationDuplicate(
  input: FacultyDuplicateCheckInput,
  messages?: { duplicateCheckFailed: string },
): Promise<FacultyDuplicateReason | null> {
  const res = await apiContract.faculty.duplicateCheck({ body: input });
  assertContractOk(res, messages?.duplicateCheckFailed ?? "Duplicate check failed");
  return (res.body as { reason?: FacultyDuplicateReason | null } | null)?.reason ?? null;
}

export function useFacultyMetrics(options?: { enabled?: boolean }) {
  return useServerMetrics<FacultyCommandMetricsSnapshot>({
    moduleId: FACULTY_MODULE_MANIFEST.moduleId,
    apiPath: FACULTY_MODULE_MANIFEST.restBasePath,
    enabled: options?.enabled,
  });
}

export {
  facultyWidgetAggregatesQueryOptions,
  useFacultyWidgetAggregates,
} from "./useFacultyWidgetAggregates";
import { assertContractOk } from "@mms/fe-core/api/contractError";

/** One-shot employee-id backfill for active faculty missing one (Setup writers). */
export async function migrateFacultyEmployeeIds(messages?: {
  migrationFailed: string;
}): Promise<{ updated: number }> {
  const res = await apiContract.faculty.migrateEmployeeIds({ body: {} });
  assertContractOk(res, messages?.migrationFailed ?? "Migration failed");
  return { updated: (res.body as { updated?: number } | null)?.updated ?? 0 };
}
