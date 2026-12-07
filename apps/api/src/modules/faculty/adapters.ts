/**
 * Composition adapter for the faculty module.
 *
 * Binds the module's kernel ports to the app-only services it may not import:
 * the auth guard's soft-deleted-account probe, contacts reconciliation, users/IAM
 * reads, RBAC invalidation and the CSV-export job runner. Called once at module
 * load from `routes/index.ts`, before background job runners register.
 */
import { configureFacultyPorts } from "@mms/mod-faculty/backend/deps";
import { facultyRepository } from "@mms/mod-faculty/backend/repository";
import {
  reconcileContactSystemTags,
  reconcileDesignationContacts,
  reconcileFacultyContactsByFacultyIds,
} from "@mms/mod-contacts/backend/use-cases";
import { loadContactsSummaryByIdsForTenant } from "@mms/mod-contacts/backend/services";
import {
  findTenantUserRowByContactId,
  listAllTenantUsersByWorkspace,
  upsertTenantUserRow,
} from "@mms/mod-iam/backend/tenant/repository";
import {
  getUserModulePreferencesByWorkspace,
  upsertUserModulePreferences,
} from "@mms/mod-iam/backend/tenant/repository";
import { getTenantUsersSettings } from "@mms/mod-iam/backend/tenant/services/usersSettingsService";
import { resolveCurrentTenantRole } from "../../lib/currentTenantRole.js";
import { tenantUserHasPermission } from "../../lib/tenantRoleCatalog.js";
import { invalidateTenantRbac } from "../../services/rbacService.js";
import { registerModuleCsvExportJobRunner } from "../../lib/registerModuleCsvExportJobRunner.js";
import { configureAccountDeletionGuard } from "../../middleware/accountDeletionGuard.js";
import { cacheAccountDeletedState, readAccountDeletedState } from "@mms/be-core/auth";

export function configureFacultyAccountDeletionGuard(): void {
  configureFacultyPorts({
    reconcileFacultyContactsByFacultyIds,
    reconcileContactSystemTags,
    reconcileDesignationContacts,
    loadContactsSummaryByIdsForTenant,
    findTenantUserRowByContactId,
    upsertTenantUserRow,
    listAllTenantUsersByWorkspace,
    getTenantUsersSettings,
    resolveCurrentTenantRole,
    tenantUserHasPermission,
    getUserModulePreferencesByWorkspace,
    upsertUserModulePreferences,
    invalidateTenantRbac,
    registerModuleCsvExportJobRunner: (options) =>
      registerModuleCsvExportJobRunner(
        options as Parameters<typeof registerModuleCsvExportJobRunner>[0],
      ),
  });
  configureAccountDeletionGuard(async (tenant: string, userId: string) => {
    // The auth pipeline already reads this flag in its batched Redis round-trip;
    // this resolver only runs on a cache miss, and writes the answer back so the
    // next request skips the per-request tombstone transaction entirely.
    const cached = await readAccountDeletedState(tenant, userId);
    if (cached !== null) return cached;
    const deleted = await facultyRepository.isDeletedByUserId(tenant, userId);
    await cacheAccountDeletedState(tenant, userId, deleted);
    return deleted;
  });
}
