/**
 * @file enrollmentsExportUtils.ts
 * @description UI-side helpers for the Enrollments export column picker.
 *
 * The server's export headers, allowed ids, and cell extraction come from
 * `enrollmentsTransferSchema`. This file only merges tenant-defined extra columns
 * the picker may offer alongside that catalog.
 */

export interface EnrollmentExportColumn {
  id: string;
  label: string;
}

/** Merges custom columns into an enrollment export column list. */
export function mergeCustomEnrollmentExportColumns(
  columns: EnrollmentExportColumn[],
  customColumns?: EnrollmentExportColumn[] | null,
): EnrollmentExportColumn[] {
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
