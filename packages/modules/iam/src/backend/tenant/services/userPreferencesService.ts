import { normalizeUserModulePreferences, type UserModulePreferences } from "@mms/contracts";
import {
  getUserModulePreferencesByWorkspace,
  getUserModulePreferencesRow,
  upsertUserModulePreferencesWithOcc,
} from "../repository/db/userModulePreferencesRepository.js";
import { requireTenant } from "@mms/be-core/http";
import { HttpDomainError } from "@mms/be-core/http/errors";
import { broadcastCollection } from "@mms/be-core/realtime";
import { invalidateTenantRbac } from "../deps.js";
import { mergeWorkspaceRolesForPrefsSave } from "../deps.js";

export async function loadUserModulePreferences(): Promise<UserModulePreferences | null> {
  const row = await getUserModulePreferencesRow(requireTenant());
  if (!row || !row.preferences || typeof row.preferences !== "object") return null;
  return {
    ...normalizeUserModulePreferences(row.preferences),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Saves users module preferences with optional OCC compare-and-set. Faculty-managed
 * composite roles omitted by the Roles editor are preserved and refreshed.
 */
export async function saveUserModulePreferences(
  preferences: UserModulePreferences | Record<string, unknown>,
  options?: { actorRole?: string; expectedUpdatedAt?: string },
): Promise<UserModulePreferences> {
  const tenant = requireTenant();
  const existingRow = await getUserModulePreferencesRow(tenant);
  const existingRaw =
    existingRow?.preferences ?? (await getUserModulePreferencesByWorkspace(tenant));
  const existing = normalizeUserModulePreferences(existingRaw);
  const incoming = normalizeUserModulePreferences(preferences, options?.actorRole);
  const workspaceRoles = await mergeWorkspaceRolesForPrefsSave(
    incoming.workspaceRoles,
    existing.workspaceRoles,
  );
  const normalized: UserModulePreferences = { ...incoming, workspaceRoles };
  const expected =
    options?.expectedUpdatedAt ??
    (typeof (preferences as { expectedUpdatedAt?: unknown }).expectedUpdatedAt === "string"
      ? (preferences as { expectedUpdatedAt: string }).expectedUpdatedAt
      : undefined);

  const outcome = await upsertUserModulePreferencesWithOcc(
    tenant,
    Object.assign({}, normalized),
    expected,
  );
  if (outcome.status === "conflict") {
    throw new HttpDomainError(
      409,
      "conflict",
      "Preferences were modified by another user. Reload and try again.",
    );
  }
  // Role catalog edits must reach the module gate on the next request and on
  // every node, so evict the whole RBAC domain (matrix + catalog).
  await invalidateTenantRbac(tenant);
  await broadcastCollection("users");
  return { ...normalized, updatedAt: outcome.updatedAt.toISOString() };
}
