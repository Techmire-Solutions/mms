/**
 * @file usersExportUtils.ts
 * @description UI-side helpers for the Users export column picker.
 *
 * The server's export headers, allowed ids, and cell extraction come from
 * `usersTransferSchema`. This file only merges tenant-defined extra columns the
 * picker may offer alongside that catalog.
 */

export interface UserExportColumn {
  id: string;
  label: string;
}

/** Merges custom columns into a user export column list. */
export function mergeCustomUserExportColumns(
  columns: UserExportColumn[],
  customColumns?: UserExportColumn[] | null,
): UserExportColumn[] {
  const seen = new Set(columns.map((c) => c.id));
  const result = [...columns];
  if (Array.isArray(customColumns)) {
    for (const col of customColumns) {
      if (col?.id && !seen.has(col.id)) {
        seen.add(col.id);
        result.push(col);
      }
    }
  }
  return result;
}
