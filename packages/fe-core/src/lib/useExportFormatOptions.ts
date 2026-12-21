import { useMemo } from "react";
import type { ExportFormatOption } from "@mms/ui/app/ExportFormatMenu";
import { useTranslation } from "../i18n/index.js";

/** File formats a Work directory export can produce. */
export type ModuleExportFileFormat = "xlsx" | "csv";

/** Excel and CSV menu options for an export action (Excel first: it opens directly in Excel). */
export function useExportFormatOptions(
  onExport: ((format: ModuleExportFileFormat) => void | Promise<void>) | undefined,
): ExportFormatOption[] | undefined {
  const { t } = useTranslation();
  return useMemo(
    () =>
      onExport
        ? [
            { id: "xlsx", label: t("common.exportExcel"), onSelect: () => onExport("xlsx") },
            { id: "csv", label: t("common.exportCsv"), onSelect: () => onExport("csv") },
          ]
        : undefined,
    [onExport, t],
  );
}
