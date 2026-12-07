/**
 * Kernel storage port — email integration config.
 *
 * Services import this seam, not `db/repositories/**` (`mms-structure-naming.mdc` §1).
 * The adapter (SQL + row mapping) stays in `db/repositories/emailIntegrationRepository.ts`.
 */

export {
  getEmailIntegrationRow,
  upsertEmailIntegrationConfigRow,
  upsertEmailIntegrationSecretsRow,
} from "../repositories/emailIntegrationRepository.js";
