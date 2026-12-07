/**
 * Kernel storage port — dashboard preferences.
 *
 * Services import this seam, not `db/repositories/**` (`mms-structure-naming.mdc` §1).
 * The adapter (SQL + CAS) stays in `db/repositories/dashboardPreferencesRepository.ts`.
 */

export {
  evictDashboardPreferencesCache,
  getDashboardPreferencesByWorkspace,
  getDashboardPreferencesWithUpdatedAt,
  saveDashboardPreferencesCas,
  upsertDashboardPreferences,
} from "../repositories/dashboardPreferencesRepository.js";
