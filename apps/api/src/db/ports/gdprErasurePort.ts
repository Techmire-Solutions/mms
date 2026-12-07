/**
 * Kernel storage port — GDPR Article 17 erasure.
 * Services import this seam, not `db/repositories/**` (`mms-structure-naming.mdc` §1).
 */

export {
  pseudonymizeContactRow,
  scrubContactChildPii,
} from "../repositories/gdprErasureRepository.js";
