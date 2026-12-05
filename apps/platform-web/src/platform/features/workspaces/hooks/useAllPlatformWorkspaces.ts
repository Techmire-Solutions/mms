import { useQueries } from "@tanstack/react-query";
import type { PlatformWorkspacesListQuery } from "@mms/contracts";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";
import {
  fetchPlatformWorkspacesPage,
  usePlatformWorkspaces,
  workspaceListQueryKey,
  type PlatformWorkspacesListParams,
} from "./usePlatformWorkspaces";

const REPORT_PAGE_SIZE = 100;

/** Number of directory pages needed for a complete (non-sample) report. */
export function workspaceReportPageCount(total: number, pageSize = REPORT_PAGE_SIZE): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  return Math.ceil(total / pageSize);
}

/**
 * Every workspace row, not just the first page.
 *
 * Reports used to fetch `limit: 100` and derive totals/trends from that page, so a
 * fleet of 205 workspaces showed “100 / 100” and a growth chart capped at 100. This
 * pages through the same directory query key (so cache/invalidation stay shared)
 * until the server `total` is covered.
 */
export function useAllPlatformWorkspaces(
  params: Omit<PlatformWorkspacesListParams, "page" | "limit"> = {},
) {
  const { isPlatformAuthenticated, canWorkspaces } = usePlatformPermissions();
  const first = usePlatformWorkspaces({ ...params, page: 1, limit: REPORT_PAGE_SIZE });
  const total = first.total;
  const pageCount = workspaceReportPageCount(total, REPORT_PAGE_SIZE);
  const restQueries = useQueries({
    queries: Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) => {
      const page = index + 2;
      const pageParams: PlatformWorkspacesListQuery = {
        ...params,
        page,
        limit: REPORT_PAGE_SIZE,
      };
      return {
        queryKey: workspaceListQueryKey(pageParams),
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          fetchPlatformWorkspacesPage(pageParams, signal),
        enabled: isPlatformAuthenticated && canWorkspaces,
        staleTime: 60_000,
      };
    }),
  });

  const pages = [first.data ?? [], ...restQueries.map((query) => query.data?.workspaces ?? [])];
  const data = pages.flat();
  const isLoading = first.isLoading || restQueries.some((query) => query.isLoading);
  const isError = first.isError || restQueries.some((query) => query.isError);

  return {
    data,
    total: total || data.length,
    isLoading,
    isError,
    refetch: first.refetch,
  };
}
