/**
 * Kernel storage port — backup/restore transaction flags.
 * Services import this seam, not `db/repositories/**` (`mms-structure-naming.mdc` §1).
 */

export { allowHardPurgeForRestore } from "../repositories/restoreRepository.js";
