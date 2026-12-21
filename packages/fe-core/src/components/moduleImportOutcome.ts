import type { BackgroundJobRecord } from "@mms/contracts";

export interface ModuleImportOutcomeIssue {
  row: number;
  reason: string;
}

export interface ModuleImportOutcome {
  imported: number;
  /** Every data row in the file: rows sent to the server plus rows the file check skipped. */
  total: number;
  failed: number;
  /** Rows the file check rejected before upload (never sent to the server). */
  skipped: number;
  /** Server failures and skipped rows, ordered by sheet row. */
  issues: ModuleImportOutcomeIssue[];
  /** Rows left out on purpose because they duplicate a saved or earlier record. */
  duplicates: number;
  /** The duplicate rows with the record each matched, ordered by sheet row. */
  duplicateIssues: ModuleImportOutcomeIssue[];
  /** Failed rows the server returned no reason for. */
  undetailed: number;
  /** Imported rows saved as new records; unset when the job does not report it. */
  added?: number;
  /** Imported rows that updated an existing record; unset when the job does not report it. */
  updated?: number;
}

/**
 * Builds the import result the user sees: one count that agrees with the formatting warnings.
 * Rows the file check rejected never reach the server, so the job alone under-reports failures
 * ("21 warnings" but "10 failed"). They are added to the total, the failed count, and the list.
 */
export function summarizeModuleImportOutcome(
  job: BackgroundJobRecord,
  fileRowErrors: ReadonlyArray<{ row: number; error: string }>,
): ModuleImportOutcome | null {
  if (!job.progress) return null;
  const imported = job.progress.current;
  const submitted = Math.max(job.progress.total, imported);
  const skippedRows = fileRowErrors.filter((issue) => issue.row > 0);
  const serverIssues = (job.errors ?? [])
    .filter((issue) => issue.kind !== "duplicate")
    .map((issue) => ({ row: issue.row, reason: issue.reason }));
  const duplicateIssues = (job.errors ?? [])
    .filter((issue) => issue.kind === "duplicate")
    .map((issue) => ({ row: issue.row, reason: issue.reason }))
    .toSorted((a, b) => a.row - b.row);
  const duplicates = new Set(duplicateIssues.map((issue) => issue.row)).size;
  const skippedIssues = skippedRows.map((issue) => ({ row: issue.row, reason: issue.error }));
  const seen = new Set<string>();
  const issues = [...serverIssues, ...skippedIssues]
    .filter((issue) => {
      const key = `${issue.row}\u0000${issue.reason}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .toSorted((a, b) => a.row - b.row);
  const skipped = new Set(skippedRows.map((issue) => issue.row)).size;
  const total = submitted + skipped;
  const failed = Math.max(0, total - imported - duplicates);
  const detailedRows = new Set(issues.map((issue) => issue.row)).size;
  return {
    imported,
    total,
    failed,
    skipped,
    issues,
    duplicates,
    duplicateIssues,
    undetailed: Math.max(0, failed - detailedRows),
    ...(typeof job.addedCount === "number" && typeof job.updatedCount === "number"
      ? { added: job.addedCount, updated: job.updatedCount }
      : {}),
  };
}
