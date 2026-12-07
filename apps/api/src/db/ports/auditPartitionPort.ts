/**
 * Kernel storage port — audit-trail partitions.
 * Services import this seam, not `db/repositories/**` (`mms-structure-naming.mdc` §1).
 */

export {
  applyAuditPartitionRls,
  auditPartitionExists,
  countAuditDefaultPartitionRows,
  createAuditPartition,
} from "../repositories/auditPartitionRepository.js";
