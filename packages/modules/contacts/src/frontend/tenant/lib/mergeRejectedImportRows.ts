import type { BackgroundJobRecord } from "@mms/contracts";

type ImportRowIssue = { row: number; reason: string };

/**
 * Adds the rows the import route rejected before queueing to the finished job's row errors.
 *
 * The worker normally reports these itself, but the route already returned them with the 202:
 * keeping them here means a rejected row always shows its reason, even when the worker that ran
 * the job did not carry them through. A row the job already explains is not repeated.
 */
export function mergeRejectedImportRows(
  job: BackgroundJobRecord,
  rejected: readonly ImportRowIssue[] | undefined,
): BackgroundJobRecord {
  if (!rejected || rejected.length === 0) return job;
  const existing = job.errors ?? [];
  const explainedRows = new Set(existing.map((issue) => issue.row));
  const added = rejected.filter((issue) => !explainedRows.has(issue.row));
  if (added.length === 0) return job;
  const errors = [...existing, ...added].toSorted((a, b) => a.row - b.row);
  return { ...job, errors };
}
