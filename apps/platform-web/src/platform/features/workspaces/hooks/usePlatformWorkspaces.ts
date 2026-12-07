import { useQuery, keepPreviousData } from "@tanstack/react-query";
import type { PlatformWorkspaceListResponse, PlatformWorkspacesListQuery } from "@mms/contracts";
import { apiContract } from "@/lib/api";
import { ApiError } from "@/lib/apiClient";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";
import { PLATFORM_QUERY_KEYS } from "@/platform/features/shell/lib/platformQueryKeys";

export { PLATFORM_WORKSPACES_QUERY_KEY } from "@/platform/features/shell/lib/platformQueryKeys";
export { usePlatformWorkspaceMetrics } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceMetrics";
export {
  useSetWorkspaceEnabled,
  useDeleteWorkspace,
  useSetWorkspaceEmailVerification,
} from "@/platform/features/workspaces/hooks/usePlatformWorkspaceListMutations";
export {
  useWorkspaceModules,
  useUpdateWorkspaceModules,
} from "@/platform/features/workspaces/hooks/usePlatformWorkspaceModules";
export {
  useResetWorkspaceAdminPassword,
  useCreateWorkspaceAdmin,
} from "@/platform/features/workspaces/hooks/usePlatformWorkspaceAdminMutations";

export type PlatformWorkspacesListParams = PlatformWorkspacesListQuery & {
  /**
   * Extra gate for on-demand surfaces (header switcher, command palette).
   * The query still requires an authenticated platform user with the
   * `workspaces` capability; this only suppresses the fetch until the surface
   * that needs the data is actually open.
   */
  enabled?: boolean;
};

/** Stable query key for one workspace directory page (shared by single/all hooks). */
export function workspaceListQueryKey(params: PlatformWorkspacesListQuery) {
  return PLATFORM_QUERY_KEYS.workspaceList({
    page: params.page ?? 1,
    limit: params.limit ?? 25,
    search: params.search ?? "",
    status: params.status ?? "all",
    sortField: params.sortField ?? "name",
    sortDir: params.sortDir ?? "asc",
    dateFrom: params.dateFrom ?? "",
    dateTo: params.dateTo ?? "",
  });
}

/** Fetch one workspace directory page; shared by the paginated and all-pages hooks. */
export async function fetchPlatformWorkspacesPage(
  params: PlatformWorkspacesListQuery,
  signal?: AbortSignal,
): Promise<PlatformWorkspaceListResponse> {
  const response = await apiContract.platform.listWorkspaces({
    query: {
      page: params.page ?? 1,
      limit: params.limit ?? 25,
      ...(params.search?.trim() ? { search: params.search.trim() } : {}),
      ...(params.status && params.status !== "all" ? { status: params.status } : {}),
      ...(params.sortField ? { sortField: params.sortField } : {}),
      ...(params.sortDir ? { sortDir: params.sortDir } : {}),
      ...(params.dateFrom ? { dateFrom: params.dateFrom } : {}),
      ...(params.dateTo ? { dateTo: params.dateTo } : {}),
    },
    signal,
    fetchOptions: { signal },
  });
  if (response.status !== 200) {
    const errorBody = response.body as { message?: string; type?: string } | undefined;
    throw new ApiError(
      response.status,
      errorBody?.message ?? "Failed to load platform workspaces",
      errorBody?.type,
    );
  }
  return response.body as PlatformWorkspaceListResponse;
}

/** Paginated platform workspace directory — params drive the query key. */
export function usePlatformWorkspaces(params: PlatformWorkspacesListParams = {}) {
  const { isPlatformAuthenticated, canWorkspaces } = usePlatformPermissions();
  const listParams: PlatformWorkspacesListQuery = {
    page: params.page ?? 1,
    limit: params.limit ?? 25,
    search: params.search,
    status: params.status,
    sortField: params.sortField,
    sortDir: params.sortDir,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
  };

  const query = useQuery({
    queryKey: workspaceListQueryKey(listParams),
    queryFn: ({ signal }) => fetchPlatformWorkspacesPage(listParams, signal),
    enabled: isPlatformAuthenticated && canWorkspaces && (params.enabled ?? true),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  return {
    data: query.data?.workspaces,
    total: query.data?.total ?? 0,
    page: query.data?.page ?? listParams.page ?? 1,
    pageSize: query.data?.pageSize ?? listParams.limit ?? 25,
    isLoading: query.isLoading,
    isError: query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
