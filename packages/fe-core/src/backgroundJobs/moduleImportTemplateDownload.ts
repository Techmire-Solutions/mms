import {
  buildImportTemplateSheets,
  generateCsvTemplate,
  type CsvTemplateColumn,
} from "@mms/contracts";
import { triggerFileDownload } from "@mms/fe-core/api/download";
import type { TranslationFunction } from "../i18n/types.js";

export type ModuleImportTemplateFormat = "xlsx" | "csv";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Excel sheet names: at most 31 characters and none of `[]:*?/\`. */
export function toImportTemplateSheetName(label: string, fallback: string): string {
  const cleaned = label
    .replace(/[[\]:*?/\\]/g, " ")
    .trim()
    .slice(0, 31)
    .trim();
  return cleaned || fallback;
}

/**
 * Downloads a module's import template. The Excel template has the exact import headers plus a
 * sample row on its first sheet (it imports as-is once the sample is replaced) and an
 * Instructions sheet listing every column as mandatory or optional with its accepted format and
 * an example. The CSV template carries the headers and the sample row only.
 */
export async function downloadModuleImportTemplate(options: {
  columns: CsvTemplateColumn[];
  moduleId: string;
  format: ModuleImportTemplateFormat;
  t: TranslationFunction;
}): Promise<void> {
  const { columns, moduleId, format, t } = options;
  const baseName = `${moduleId}_import_template`;
  if (format === "csv") {
    const csv = generateCsvTemplate(columns);
    triggerFileDownload(new Blob([csv], { type: "text/csv;charset=utf-8;" }), `${baseName}.csv`);
    return;
  }
  const { data, instructions } = buildImportTemplateSheets(columns, {
    column: t("module.import.template.column"),
    required: t("module.import.template.required"),
    format: t("module.import.template.format"),
    example: t("module.import.template.example"),
    yes: t("module.import.template.mandatory"),
    no: t("module.import.template.optional"),
    freeText: t("module.import.template.freeText"),
  });
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const dataSheet = XLSX.utils.aoa_to_sheet(data);
  // Wide enough to read each header without resizing.
  dataSheet["!cols"] = columns.map((column) => ({ wch: Math.max(14, column.header.length + 4) }));
  XLSX.utils.book_append_sheet(
    workbook,
    dataSheet,
    toImportTemplateSheetName(t("module.import.template.dataSheet"), "Data"),
  );
  const instructionsSheet = XLSX.utils.aoa_to_sheet(instructions);
  instructionsSheet["!cols"] = [{ wch: 28 }, { wch: 12 }, { wch: 48 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(
    workbook,
    instructionsSheet,
    toImportTemplateSheetName(t("module.import.template.instructionsSheet"), "Instructions"),
  );
  const bytes: ArrayBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  triggerFileDownload(new Blob([bytes], { type: XLSX_MIME }), `${baseName}.xlsx`);
}
