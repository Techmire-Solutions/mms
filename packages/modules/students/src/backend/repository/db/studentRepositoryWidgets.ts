/** Students widget aggregates + linked-contact / registration SQL — stable barrel. */
export { aggregateStudentsWidgetQueries } from "./studentRepositoryWidgetsAggregate.js";
export {
  listStudentLinkedContactIdsSql,
  countStudentsForNextGrNumber,
  findStudentRegistrationConflictSql,
  findStudentRegistrationConflictMatchSql,
  findSoftDeletedStudentByContactIdSql,
  type StudentRegistrationConflictMatch,
} from "./studentRepositoryWidgetsOps.js";
export {
  findActiveGrNumberOwnersSql,
  findActiveStudentIdOwnersSql,
  findActiveContactOwnersSql,
} from "./studentRepositoryGrOwners.js";
