import {
  countStudentsByWorkspace,
  findStudentById,
  findStudentsByIds,
  resolveStudentsByIdentifiers,
  saveStudent,
  saveStudentInsertOnly,
  saveStudentIfVersionMatches,
  bulkSaveStudents,
  bulkSoftDeleteStudentsSql,
  bulkRestoreStudentsSql,
} from "../repository/db/studentRepository.js";
import type { Student } from "@mms/contracts";
import {
  listStudentsPage,
  aggregateStudentsCommandMetrics,
  listActiveStudentsMissingGrNumber,
  bulkUpdateStudentsStatusSql,
} from "../repository/db/studentRepositoryList.js";
import {
  aggregateStudentsWidgetQueries,
  listStudentLinkedContactIdsSql,
  countStudentsForNextGrNumber,
  findStudentRegistrationConflictSql,
  findStudentRegistrationConflictMatchSql,
  findActiveGrNumberOwnersSql,
  findActiveStudentIdOwnersSql,
  findActiveContactOwnersSql,
  findSoftDeletedStudentByContactIdSql,
} from "../repository/db/studentRepositoryWidgets.js";
import { guardStudentSoftDelete } from "../repository/db/studentDeleteGuard.js";
import {
  generateNextGrNumberSql,
  generateNextGrNumberBatchSql,
  previewNextGrNumberSql,
} from "../repository/db/studentRepositorySequence.js";
import { findSessionNamesSql } from "../repository/db/studentSessionNames.js";
import type { StudentsRepository } from "./studentsRepository.js";

/**
 * Drizzle adapter for `StudentsRepository`.
 *
 * Delegates to the existing tenant-scoped Drizzle repository functions; the
 * interface is the contract use cases depend on (SSOT storage gateway).
 */
function createStudentsRepository(): StudentsRepository {
  return {
    countByWorkspace: (tenant, options) => countStudentsByWorkspace(tenant, options),
    listPage: (tenant, query) => listStudentsPage(tenant, query),
    findById: (tenant, id, options) => findStudentById(tenant, id, options),
    findByIds: (tenant, ids, options) => findStudentsByIds(tenant, ids, options),
    resolveByIdentifiers: (tenant, ids, options) =>
      resolveStudentsByIdentifiers(tenant, ids, options),
    save: (tenant, student) => saveStudent(tenant, student as Student),
    saveInsertOnly: (tenant, student) => saveStudentInsertOnly(tenant, student as Student),
    saveIfVersionMatches: (tenant, student, expectedUpdatedAt) =>
      saveStudentIfVersionMatches(tenant, student as Student, expectedUpdatedAt),
    bulkSave: (tenant, students) => bulkSaveStudents(tenant, students as Student[]),
    aggregateCommandMetrics: (tenant, periodDays, scopedSectionIds) =>
      aggregateStudentsCommandMetrics(tenant, periodDays, scopedSectionIds),
    aggregateWidgetQueries: (tenant, queries, scopedSectionIds) =>
      aggregateStudentsWidgetQueries(tenant, queries, scopedSectionIds),
    listLinkedContactIds: (tenant, excludeStudentId, onlyContactIds) =>
      listStudentLinkedContactIdsSql(tenant, excludeStudentId, onlyContactIds),
    countNextGrNumber: (tenant, input) =>
      countStudentsForNextGrNumber(tenant, input.regDate, input.restartAnnually),
    previewNextGrNumber: (tenant, input) => previewNextGrNumberSql(tenant, input),
    generateNextGrNumber: (tenant, input) => generateNextGrNumberSql(tenant, input),
    generateNextGrNumberBatch: (tenant, count, input) =>
      generateNextGrNumberBatchSql(tenant, count, input),
    findRegistrationConflict: (tenant, input, options) =>
      findStudentRegistrationConflictSql(tenant, input, options),
    findRegistrationConflictMatch: (tenant, input, options) =>
      findStudentRegistrationConflictMatchSql(tenant, input, options),
    findActiveGrNumberOwners: (tenant, grNumbers) => findActiveGrNumberOwnersSql(tenant, grNumbers),
    findActiveStudentIdOwners: (tenant, studentIds) =>
      findActiveStudentIdOwnersSql(tenant, studentIds),
    findSessionNames: (tenant) => findSessionNamesSql(tenant),
    findActiveContactOwners: (tenant, contactIds) => findActiveContactOwnersSql(tenant, contactIds),
    findSoftDeletedByContactId: (tenant, contactId) =>
      findSoftDeletedStudentByContactIdSql(tenant, contactId),
    listActiveMissingGrNumber: (tenant, options) =>
      listActiveStudentsMissingGrNumber(tenant, options),
    bulkUpdateStatusSql: (tenant, ids, status, updatedBy) =>
      bulkUpdateStudentsStatusSql(tenant, ids, status, updatedBy),
    bulkSoftDelete: (tenant, ids, deletedBy, deletionReason) =>
      bulkSoftDeleteStudentsSql(tenant, ids, deletedBy, deletionReason),
    bulkRestore: (tenant, ids, userId, restoredAt) =>
      bulkRestoreStudentsSql(tenant, ids, userId, restoredAt),
    guardDeleteDependents: (tenant, ids) => guardStudentSoftDelete(tenant, ids),
  };
}

/** Default Drizzle-backed instance used by the production use-case layer. */
export const studentsRepository: StudentsRepository = createStudentsRepository();
