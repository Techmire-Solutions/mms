/**
 * @file csvTemplateGenerator.ts
 * @description Generates RFC 4180 CSV template strings for module data imports.
 */

import { buildCsvContent } from "./csvUtils.js";

export interface CsvTemplateColumn {
  header: string;
  sample?: string | number;
  required?: boolean;
  /** Accepted value format, shown in the template's instructions. */
  format?: string;
}

/**
 * Generates downloadable CSV template content with header and sample rows.
 */
export function generateCsvTemplate(columns: CsvTemplateColumn[]): string {
  if (!columns || columns.length === 0) return "";

  const headers = columns.map((col) => col.header);
  const sampleRow = columns.map((col) => col.sample ?? "");

  const rows: unknown[][] = [headers];
  if (sampleRow.some((val) => val !== "")) {
    rows.push(sampleRow);
  }

  return buildCsvContent(rows);
}

/** Localized words used by the template's instructions sheet. */
export interface ImportTemplateInstructionLabels {
  column: string;
  required: string;
  format: string;
  example: string;
  yes: string;
  no: string;
  freeText: string;
}

/**
 * Builds the two sheets of an Excel import template: `data` (exact import headers plus one
 * sample row, so the file imports as-is after the sample is replaced) and `instructions`
 * (one line per column saying whether it is mandatory, the accepted format and an example).
 * Mandatory columns are listed first in the instructions so they stand out.
 */
export function buildImportTemplateSheets(
  columns: CsvTemplateColumn[],
  labels: ImportTemplateInstructionLabels,
): { data: Array<Array<string | number>>; instructions: string[][] } {
  const data: Array<Array<string | number>> = [columns.map((col) => col.header)];
  if (columns.some((col) => col.sample !== undefined && col.sample !== "")) {
    data.push(columns.map((col) => col.sample ?? ""));
  }
  const ordered = [
    ...columns.filter((col) => col.required),
    ...columns.filter((col) => !col.required),
  ];
  const instructions: string[][] = [
    [labels.column, labels.required, labels.format, labels.example],
    ...ordered.map((col) => [
      col.header,
      col.required ? labels.yes : labels.no,
      col.format ?? labels.freeText,
      col.sample === undefined ? "" : String(col.sample),
    ]),
  ];
  return { data, instructions };
}
