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

/**
 * Saves the preferences the caller actually changed.
 *
 * Only keys PRESENT on the input are sent: defaulting absent keys would echo
 * `workspaceRoles` on every Preferences save (a privilege-bearing field the
 * server accepts only from an admin), and would overwrite fields the caller
 * never saw.
 */
export async function saveUserPreferencesAsync(
  preferences: UserModulePreferences | UsersSettings,
): Promise<UserModulePreferences> {
  const source = preferences as Record<string, unknown>;
  const payload: Record<string, unknown> = {};
  if (typeof source.requireEmailVerification === "boolean") {
    payload.requireEmailVerification = source.requireEmailVerification;
  }
  if (typeof source.defaultViewLayout === "string") {
    payload.defaultViewLayout = source.defaultViewLayout;
  }
  if (Array.isArray(source.workspaceRoles)) {
    payload.workspaceRoles = normalizeUserModulePreferences(preferences).workspaceRoles;
  }
  const expectedUpdatedAt =
    (source.expectedUpdatedAt as string | undefined) ?? (source.updatedAt as string | undefined);
  if (expectedUpdatedAt) payload.expectedUpdatedAt = expectedUpdatedAt;
  const response = await apiContract.users.updatePreferences({ body: payload });
  assertContractOk(response, "Failed to save user preferences");
  const data = response.body as { success: boolean; preferences: UserModulePreferences };
  const saved = normalizeUserModulePreferences(data?.preferences ?? payload);
  _memoryPreferences = saved;
  return saved;
}
