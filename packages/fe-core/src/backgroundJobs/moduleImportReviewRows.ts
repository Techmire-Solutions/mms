import {
  IMPORT_ERROR_COLUMN_HEADER,
  IMPORT_NOTE_COLUMN_HEADER,
  buildCsvContent,
  type ImportDuplicateIssue,
  type ImportExistingMatch,
} from "@mms/contracts";
import { triggerFileDownload } from "@mms/fe-core/api/download";
import type { TranslationFunction } from "../i18n/types.js";

/**
 * Why each row of a file would not be imported as new, in file row order: a saved record it
 * matches (with the fields it would change), a repeat of an earlier row, or an error.
 */
export function collectImportReviewNotes(options: {
  fileErrors: Array<{ row: number; error: string }>;
  preflightErrors: Array<{ row: number; reason: string }>;
  existingMatches: ImportExistingMatch[];
  duplicates: ImportDuplicateIssue[];
  t: TranslationFunction;
}): Map<number, string[]> {
  const { t } = options;
  const notes = new Map<number, string[]>();
  const add = (row: number, note: string) => {
    const list = notes.get(row) ?? [];
    if (!list.includes(note)) list.push(note);
    notes.set(row, list);
  };
  for (const match of options.existingMatches) {
    add(
      match.row,
      match.changes?.length
        ? t("module.import.review.changedRow", {
            row: match.row,
            name: match.existingLabel,
            fields: match.changes.join(", "),
          })
        : t("module.import.review.existingRow", {
            row: match.row,
            name: match.existingLabel,
            field: match.matchedOn,
          }),
    );
  }
  for (const issue of options.duplicates) {
    add(issue.row, t("module.import.rowError", { row: issue.row, error: issue.reason }));
  }
  for (const issue of options.fileErrors) {
    if (issue.row > 0)
      add(issue.row, t("module.import.rowError", { row: issue.row, error: issue.error }));
  }
  for (const issue of options.preflightErrors) {
    add(issue.row, t("module.import.rowError", { row: issue.row, error: issue.reason }));
  }
  return notes;
}

/**
 * The file's own rows (header and cells as read) for every row with a note, plus an
 * "Import Note" column. Earlier note/error columns are dropped, so the download can be edited and
 * imported again: the mapper ignores the note column. Returns null when no row has a note.
 */
export function buildImportReviewRowsCsv(
  sourceGrid: string[][],
  notes: Map<number, string[]>,
): string | null {
  const header = sourceGrid[0];
  if (!header || notes.size === 0) return null;
  const ignored = new Set(
    [IMPORT_ERROR_COLUMN_HEADER, IMPORT_NOTE_COLUMN_HEADER].map((name) => name.toLowerCase()),
  );
  const kept = header.flatMap((cell, index) =>
    ignored.has(String(cell).trim().toLowerCase()) ? [] : [index],
  );
  const rows = [...notes.keys()]
    .filter((row) => row > 1 && row <= sourceGrid.length)
    .sort((a, b) => a - b)
    .map((row) => {
      const cells = sourceGrid[row - 1] ?? [];
      return [...kept.map((index) => cells[index] ?? ""), (notes.get(row) ?? []).join(" | ")];
    });
  if (rows.length === 0) return null;
  return buildCsvContent([
    [...kept.map((index) => header[index] ?? ""), IMPORT_NOTE_COLUMN_HEADER],
    ...rows,
  ]);
}

/** Downloads the rows to check before an import; does nothing when every row is new. */
export function downloadImportReviewRows(
  options: Parameters<typeof collectImportReviewNotes>[0] & {
    sourceGrid: string[][];
    filename: string;
  },
): boolean {
  const csv = buildImportReviewRowsCsv(options.sourceGrid, collectImportReviewNotes(options));
  if (!csv) return false;
  const name = options.filename.replace(/\.[^.]+$/, "") || "import";
  triggerFileDownload(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    `${name}_rows_to_check.csv`,
  );
  return true;
}
