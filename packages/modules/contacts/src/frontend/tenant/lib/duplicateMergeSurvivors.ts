/**
 * Tracks which contacts remain after a run of duplicate merges.
 *
 * The merged-away contact leaves the set (it may have survived an earlier merge) and the kept
 * contact joins it, so the size is the number of people the merged records collapsed into.
 */
export function recordDuplicateMergeSurvivor(
  survivors: ReadonlySet<string>,
  keepId: string | number,
  otherId: string | number,
): ReadonlySet<string> {
  const next = new Set(survivors);
  next.delete(String(otherId));
  next.add(String(keepId));
  return next;
}
