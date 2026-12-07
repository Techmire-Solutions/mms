import type { QueryClient } from "@tanstack/react-query";
import { isModuleAccessDenialCode } from "@mms/contracts/settings/moduleAccessDenialCodes";
import { isApiError } from "../api/errors";

/** Kept free of contract schemas so the entry bundle never pulls zod. */
export const MODULE_ACCESS_QUERY_KEY = ["auth", "module-access"] as const;

export function refreshModuleAccessOnDenial(queryClient: QueryClient, error: unknown): void {
  if (isApiError(error) && error.status === 403 && isModuleAccessDenialCode(error.code)) {
    void queryClient.invalidateQueries({ queryKey: MODULE_ACCESS_QUERY_KEY });
  }
}
