/**
 * Row ids for a contact's child collection, unique within the list.
 *
 * Child rows are keyed by (workspace, contact, id). A merge unions two contacts'
 * rows, and both sides usually carry the same positional ids (`edu-1`), so the
 * stored id is kept only for its first occurrence; repeats and blanks get the
 * positional fallback, suffixed until it is unused.
 */
export function assignUniqueChildIds(
  items: ReadonlyArray<{ id?: string | null }>,
  fallback: (idx: number) => string,
): string[] {
  const taken = new Set(items.map((item) => item.id?.trim() ?? "").filter((id) => id.length > 0));
  const used = new Set<string>();
  return items.map((item, idx) => {
    const stored = item.id?.trim() ?? "";
    if (stored && !used.has(stored)) {
      used.add(stored);
      return stored;
    }
    const base = fallback(idx);
    let candidate = base;
    for (let n = 2; used.has(candidate) || (candidate !== stored && taken.has(candidate)); n += 1) {
      candidate = `${base}-${n}`;
    }
    used.add(candidate);
    return candidate;
  });
}
