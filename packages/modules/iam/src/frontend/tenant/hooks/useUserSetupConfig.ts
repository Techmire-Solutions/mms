import { useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  USERS_MODULE_MANIFEST,
  composeUsersSettings,
  normalizeUserModulePreferences,
  normalizeUsersSettings,
  type UserModulePreferences,
  type UsersSettings,
} from "@mms/contracts";
import { SETUP_STALE_TIME } from "@mms/fe-core/query/queryClient";
import { createModuleSetupConfigHooks } from "@mms/fe-core/query/createModuleSetupConfigHooks";
import { useAuthOrNull, useQueryClientOrFallback } from "@mms/fe-core/query/optionalQueryContext";
import {
  fetchUserFieldConfig,
  fetchUserPreferences,
  saveUserFieldConfigAsync,
  saveUserPreferencesAsync,
  setUserPreferencesMemory,
} from "./userSetupConfigApi";

export const USERS_PREFERENCES_QUERY_KEY = [
  USERS_MODULE_MANIFEST.collectionKey,
  "preferences",
] as const;

export const USERS_FIELD_CONFIG_QUERY_KEY = [
  USERS_MODULE_MANIFEST.collectionKey,
  "field-config",
] as const;

const DEFAULT_USER_FIELD_CONFIG: UsersSettings = normalizeUsersSettings(null);

const setupConfigHooks = createModuleSetupConfigHooks<UserModulePreferences>({
  preferencesQueryKey: USERS_PREFERENCES_QUERY_KEY,
  fetchPreferences: fetchUserPreferences,
  savePreferences: saveUserPreferencesAsync,
  setPreferencesMemory: setUserPreferencesMemory,
  preferencesPlaceholder: () => normalizeUserModulePreferences(null),
});

export const useUserPreferencesQuery = setupConfigHooks.usePreferencesQuery;
export const useUserPreferencesMutation = setupConfigHooks.usePreferencesMutation;

/** Tenant field registry (custom fields & system fields) from GET /api/users/field-config. */
export function useUserFieldConfigQuery() {
  const auth = useAuthOrNull();
  const client = useQueryClientOrFallback();
  return useQuery(
    {
      queryKey: USERS_FIELD_CONFIG_QUERY_KEY,
      queryFn: ({ signal }) => fetchUserFieldConfig(signal),
      enabled: Boolean(auth?.isAuthenticated),
      placeholderData: DEFAULT_USER_FIELD_CONFIG,
      staleTime: SETUP_STALE_TIME,
      gcTime: 10 * 60_000,
    },
    client,
  );
}

/** Saves the Users field registry. */
export function useUserFieldConfigMutation() {
  const client = useQueryClientOrFallback();
  return useMutation(
    {
      mutationFn: (config: UsersSettings) => saveUserFieldConfigAsync(config),
      onSuccess: (saved) => {
        client.setQueryData(USERS_FIELD_CONFIG_QUERY_KEY, saved);
        void client.invalidateQueries({ queryKey: USERS_FIELD_CONFIG_QUERY_KEY });
      },
    },
    client,
  );
}

/** Composed UsersSettings from field-config + preferences queries (preserving OCC updatedAt). */
export function useComposedUsersSettings(): UsersSettings {
  const fieldConfigQuery = useUserFieldConfigQuery();
  const prefsQuery = useUserPreferencesQuery();
  return useMemo(
    () =>
      composeUsersSettings(
        fieldConfigQuery.data ?? null,
        prefsQuery.data ?? null,
        fieldConfigQuery.data?.formTabs,
      ),
    [fieldConfigQuery.data, prefsQuery.data],
  );
}
