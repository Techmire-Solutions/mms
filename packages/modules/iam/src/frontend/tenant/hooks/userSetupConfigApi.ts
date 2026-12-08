/**
 * Users Setup field-config + preferences via typed REST.
 */
import {
  normalizeUserModulePreferences,
  normalizeUsersSettings,
  stripUserFieldConfigForPersist,
  type UserModulePreferences,
  type UsersSettings,
} from "@mms/contracts";
import { apiContract } from "@mms/fe-core/api/tsRest";
import { assertContractOk } from "@mms/fe-core/api/contractError";

let _memoryFieldConfig: UsersSettings | null = null;
let _memoryPreferences: UserModulePreferences | null = null;

export function setUserFieldConfigMemory(config: UsersSettings): void {
  _memoryFieldConfig = normalizeUsersSettings(config);
}

export function setUserPreferencesMemory(preferences: UserModulePreferences): void {
  _memoryPreferences = normalizeUserModulePreferences(preferences);
}

export async function fetchUserFieldConfig(signal?: AbortSignal): Promise<UsersSettings> {
  const response = await apiContract.users.getFieldConfig({
    query: {},
    params: {},
    extraHeaders: {},
    signal,
    fetchOptions: { signal },
  });
  assertContractOk(response, "Failed to load user field config");
  const data = response.body as { config: UsersSettings | null };
  const merged = normalizeUsersSettings(data?.config ?? null);
  _memoryFieldConfig = merged;
  return merged;
}

export async function saveUserFieldConfigAsync(config: UsersSettings): Promise<UsersSettings> {
  const bodyPayload = stripUserFieldConfigForPersist(config);
  const response = await apiContract.users.updateFieldConfig({ body: bodyPayload });
  assertContractOk(response, "Failed to save user field config");
  const data = response.body as { success: boolean; config: UsersSettings };
  const saved = normalizeUsersSettings({
    ...(data?.config ?? bodyPayload),
    formTabs: data?.config?.formTabs ?? config.formTabs,
  });
  _memoryFieldConfig = saved;
  return saved;
}

export async function fetchUserPreferences(signal?: AbortSignal): Promise<UserModulePreferences> {
  const response = await apiContract.users.getPreferences({
    query: {},
    params: {},
    extraHeaders: {},
    signal,
    fetchOptions: { signal },
  });
  assertContractOk(response, "Failed to load user preferences");
  const data = response.body as { preferences: UserModulePreferences };
  const normalized = normalizeUserModulePreferences(data?.preferences ?? null);
  _memoryPreferences = normalized;
  return normalized;
}

export async function saveUserPreferencesAsync(
  preferences: UserModulePreferences | UsersSettings,
): Promise<UserModulePreferences> {
  const normalized = normalizeUserModulePreferences(preferences);
  const expectedUpdatedAt =
    (preferences as { expectedUpdatedAt?: string; updatedAt?: string }).expectedUpdatedAt ??
    normalized.updatedAt;
  const payload = expectedUpdatedAt ? { ...normalized, expectedUpdatedAt } : normalized;
  const response = await apiContract.users.updatePreferences({ body: payload });
  assertContractOk(response, "Failed to save user preferences");
  const data = response.body as { success: boolean; preferences: UserModulePreferences };
  const saved = normalizeUserModulePreferences(data?.preferences ?? normalized);
  _memoryPreferences = saved;
  return saved;
}
