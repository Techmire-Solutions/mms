/**
 * Kernel storage port — SMS integration config.
 *
 * Services import this seam, not `db/repositories/**` (`mms-structure-naming.mdc` §1).
 * The adapter (SQL + row mapping) stays in `db/repositories/smsIntegrationRepository.ts`.
 */

export {
  getSmsIntegrationRow,
  upsertSmsIntegrationConfigRow,
  upsertSmsIntegrationSecretsRow,
} from "../repositories/smsIntegrationRepository.js";
