import type {
  StudentsCommandMetricsSnapshot,
  StudentsWidgetAggregateResult,
  StudentsWidgetQuery,
} from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import type { StudentsRepository } from "../repository/studentsRepository.js";
import { studentsRepository } from "../repository/studentsRepositoryAdapter.js";

export async function loadStudentsCommandMetrics(
  options?: { scopedSectionIds?: string[] },
  repo: StudentsRepository = studentsRepository,
): Promise<StudentsCommandMetricsSnapshot> {
  const tenant = getRequestTenant();
  if (!tenant) {
    return {
      total: 0,
      active: 0,
      inactive: 0,
      suspended: 0,
      newThisPeriod: 0,
      newPriorPeriod: 0,
    };
  }
  return repo.aggregateCommandMetrics(tenant, undefined, options?.scopedSectionIds);
}

export async function loadStudentsWidgetAggregates(
  queries: StudentsWidgetQuery[],
  options?: { scopedSectionIds?: string[] },
  repo: StudentsRepository = studentsRepository,
): Promise<Record<string, StudentsWidgetAggregateResult>> {
  const tenant = getRequestTenant();
  if (!tenant) return {};
  return repo.aggregateWidgetQueries(tenant, queries, options?.scopedSectionIds);
}

/** Session id → name for the current workspace (exports show names, students store ids). */
export async function loadStudentSessionNames(
  repo: StudentsRepository = studentsRepository,
): Promise<ReadonlyMap<string, string>> {
  const tenant = getRequestTenant();
  if (!tenant || !repo.findSessionNames) return new Map();
  return repo.findSessionNames(tenant);
}
