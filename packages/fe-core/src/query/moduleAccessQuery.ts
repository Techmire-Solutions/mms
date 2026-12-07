import { queryOptions } from "@tanstack/react-query";
import {
  moduleAccessContract,
  moduleAccessResponseSchema,
  type ModuleAvailabilityMap,
} from "@mms/contracts";
import { MODULE_ACCESS_QUERY_KEY } from "./moduleAccessDenial";
export { MODULE_ACCESS_QUERY_KEY };
import { apiJson } from "../api/client";

/**
 * The `auth` segment keeps this query out of IndexedDB persistence
 * (`canPersistQuery`), so access is only ever taken from a network response in
 * the current session — never from browser storage.
 */

export async function fetchModuleAccess(signal?: AbortSignal): Promise<ModuleAvailabilityMap> {
  const body = await apiJson<unknown>(moduleAccessContract.get.path, { signal });
  return moduleAccessResponseSchema.parse(body).modules;
}

export function moduleAccessQueryOptions(enabled: boolean) {
  return queryOptions({
    queryKey: MODULE_ACCESS_QUERY_KEY,
    queryFn: ({ signal }) => fetchModuleAccess(signal),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 2,
  });
}
