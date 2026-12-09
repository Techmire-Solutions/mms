/**
 * @file directoryPageClamp.ts
 * @description Client-side page clamping for the paged contacts directory.
 *
 * Deleting (or restoring out of) the last row of a page leaves the pager pointing
 * past the end: the fetch returns `contacts: []` with a valid `total`, the list
 * renders its empty state, and — before this helper — the pager disappeared
 * because `ContactsList` gated it on the row count. The operator was stranded on
 * an out-of-range page with no way back to page 1.
 *
 * Keep this pure: the hook owns the side effect (`setListPage`), the tests pin the
 * arithmetic.
 */

export interface DirectoryPageClampInput {
  /** Page the directory is currently showing (1-based). */
  page: number;
  /** Rows the server returned for that page. */
  rowCount: number;
  /** Total rows matching the current filters (server truth, not the page slice). */
  total: number;
  /** Page size the server applied. */
  limit: number;
}

/**
 * Returns the page to switch to when the current page has gone out of range, or
 * `null` when the directory is already in a valid state.
 *
 * - `null` while the page still has rows, on page 1, or for non-finite totals.
 * - `1` when the whole directory is now empty (nothing to page through).
 * - the last page with rows when the current page emptied but rows remain.
 */
export function resolveDirectoryPageClamp({
  page,
  rowCount,
  total,
  limit,
}: DirectoryPageClampInput): number | null {
  if (page <= 1 || rowCount > 0) return null;
  if (!Number.isFinite(total) || total < 0) return null;
  if (total === 0) return 1;

  const safeLimit = Number.isFinite(limit) && limit > 0 ? limit : 1;
  const lastPage = Math.max(1, Math.ceil(total / safeLimit));
  return lastPage === page ? null : lastPage;
}
