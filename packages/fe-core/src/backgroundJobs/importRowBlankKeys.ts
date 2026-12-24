/**
 * Columns that are in the import file but blank on a parsed row. Blank cells are left off the
 * row object, so modules that compare against saved records (Contacts) read them here to tell
 * an emptied cell from a column the file does not have. Keyed by the parsed row object.
 */
const blankKeysByRow = new WeakMap<object, readonly string[]>();

export function setImportRowBlankKeys(row: unknown, keys: readonly string[] | undefined): void {
  if (row && typeof row === "object" && keys && keys.length > 0) blankKeysByRow.set(row, keys);
}

export function getImportRowBlankKeys(row: unknown): readonly string[] {
  return row && typeof row === "object" ? (blankKeysByRow.get(row) ?? []) : [];
}
