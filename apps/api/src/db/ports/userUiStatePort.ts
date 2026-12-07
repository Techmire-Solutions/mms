/**
 * Kernel storage port — per-user UI state.
 * Services import this seam, not `db/repositories/**` (`mms-structure-naming.mdc` §1).
 */

export { loadUserUiState, saveUserUiState } from "../repositories/userUiStateRepository.js";
