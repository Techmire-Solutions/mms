/**
 * @file bulkSelectionRetention.ts
 * @description What a bulk delete/restore should leave selected.
 *
 * The server reports per-row outcomes: contacts it kept because an active
 * student/staff/workshop link still uses them (`blocked`) and restore conflicts
 * (`conflicts`). Clearing the whole selection on any partial failure forces the
 * operator to re-find and re-select the rows the server named — the ones that
 * still need an action. Clear only when the batch fully succeeded.
 */

export interface BulkFailureOutcome {
  /** Rows the server reported as failed. `0` means the whole batch succeeded. */
  failed: number;
  /** The subset of failed rows the server identified by id. */
  failedIds: readonly string[];
  /** The request itself failed (transport/5xx), so no per-row outcome exists. */
  unknown?: boolean;
}

/**
 * Returns the ids that should stay selected.
 *
 * - fully successful batch → `[]` (nothing left to act on)
 * - unknown outcome → the whole selection (retry the batch)
 * - identified failures only → just those ids
 * - some failures with no id (server under-reported) → the whole selection, since
 *   silently dropping the unidentifiable ones would lose the retry target
 */
export function retainSelectionOnFailure<T extends string | number>(
  selected: readonly T[],
  outcome: BulkFailureOutcome,
): T[] {
  if (outcome.unknown) return [...selected];
  if (outcome.failed <= 0) return [];

  const failedIds = new Set(outcome.failedIds.map(String));
  if (failedIds.size === 0 || outcome.failed > failedIds.size) return [...selected];
  return selected.filter((id) => failedIds.has(String(id)));
}
