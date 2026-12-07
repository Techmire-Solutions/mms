/**
 * Kernel storage port — workspace.
 *
 * Kernel services under `apps/api/src/services/**` depend on this module, never on
 * `db/repositories/**` directly (`mms-structure-naming.mdc` §1: services reach storage
 * through a port; only adapters and composition import the SQL layer). The SQL lives in
 * `db/repositories/workspaceRepository.ts`; this file is the seam that keeps the kernel
 * free of Drizzle imports and gives tests a single module to mock.
 */

export {
  countWorkspaceFleetStatus,
  deleteWorkspaceRow,
  getWorkspaceWithBranding,
  listWorkspaceRowsPage,
  listWorkspaceRowsWithBranding,
  updateWorkspaceBrandingRow,
  findWorkspaceRowBySubdomain,
  getWorkspaceBranding,
  getWorkspaceGlobalSettings,
  getWorkspaceGrantedModulesRepo,
  insertWorkspaceRow,
  updateWorkspaceEnabledRow,
  updateWorkspaceGrantedAndEnabledModulesRepo,
  upsertWorkspaceBranding,
  upsertWorkspaceGlobalSettings,
  workspaceSubdomainExists,
} from "../repositories/workspaceRepository.js";

export type { ProvisionedWorkspaceAdmin } from "../repositories/workspaceRowMappers.js";
