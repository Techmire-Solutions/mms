import React, { useRef, useState } from "react";
import { FileSpreadsheet, FileText, Printer, Settings as SettingsIcon } from "lucide-react";
import { useTranslation } from "../i18n/index.js";
import { Button } from "@mms/ui";
import { useRovingToolbar } from "../hooks/index.js";
import { ExportPdfSettingsPopover } from "./ExportPdfSettingsPopover";
import { exportExcel, exportPdf, type ExportColumn } from "./exportToolbarUtils";
import { ExportToolbarCompact } from "./ExportToolbarCompact";

export type { ExportColumn } from "./exportToolbarUtils";

export interface ExportToolbarProps {
  title: string;
  columns?: ExportColumn[];
  rows?: Record<string, unknown>[];
  filename?: string;
  moduleId?: string;
  exportLabel?: string;
  onPrint?: () => void;
  data?: unknown[];
  headers?: string[];
  variant?: "default" | "compact";
  /** When set, Excel/PDF resolve rows at click time (full filtered export). */
  resolveRows?: () => Promise<Record<string, unknown>[]>;
  /**
   * Hide the client-side PDF control. Accounting statements use the server Typst
   * renderer instead, so RTL scripts are shaped and laid out correctly.
   */
  hidePdf?: boolean;
}

export function ExportToolbar({
  title,
  columns,
  rows,
  filename,
  moduleId,
  exportLabel,
  onPrint,
  data,
  headers,
  variant,
  resolveRows,
  hidePdf = false,
}: ExportToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  const toolbarRef = useRovingToolbar<HTMLDivElement>();
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsIdPrefix = `export-${React.useId().replace(/:/g, "")}`;
  const [orientation, setOrientation] = useState<"p" | "l">("p");
  const [formatSize, setFormatSize] = useState<string>("a4");
  const [showPdfSettings, setShowPdfSettings] = useState<boolean>(false);
  const [compactFormat, setCompactFormat] = useState<"excel" | "pdf">("excel");
  const [exporting, setExporting] = useState(false);

  const resolvedVariant = variant || (rows || data || resolveRows ? "default" : "compact");
  const resolvedFilename = (() => filename || title.toLowerCase().replace(/\s+/g, "_"))();

  const [titlePrefix, titleSuffix] = (() => {
    const parts = t("reports.export.title", { name: "||TITLE||" }).split("||TITLE||");
    return [parts[0] || "", parts[1] || ""];
  })();

  const finalRows = (() => rows || (data as Record<string, unknown>[]) || [])();
  const finalColumns = (() =>
    columns || (headers ? headers.map((h) => ({ header: h, key: h })) : []))();
  const canExport = Boolean(resolveRows) || finalRows.length > 0;

  const handlePrint = (): void => {
    if (onPrint) {
      onPrint();
      return;
    }
    window.print();
  };

  const resolveExportRows = async (): Promise<Record<string, unknown>[]> => {
    if (resolveRows) return resolveRows();
    return finalRows;
  };

  const handleExcelExport = async (): Promise<void> => {
    setExporting(true);
    try {
      const exportRows = await resolveExportRows();
      await exportExcel({
        title,
        columns: finalColumns,
        rows: exportRows,
        filename: resolvedFilename,
        moduleId,
        exportLabel,
        sourceColumns: columns,
        sourceHeaders: headers,
      });
    } finally {
      setExporting(false);
    }
  };

  const handlePdfExport = async (): Promise<void> => {
    setExporting(true);
    try {
      const exportRows = await resolveExportRows();
      await exportPdf({
        title,
        rows: exportRows,
        filename: resolvedFilename,
        orientation,
        formatSize,
        variant: resolvedVariant,
        sourceColumns: columns,
        sourceHeaders: headers,
      });
    } finally {
      setExporting(false);
    }
  };

  if (resolvedVariant === "compact") {
    return (
      <ExportToolbarCompact
        compactFormat={compactFormat}
        onCompactFormatChange={setCompactFormat}
        onExport={() => {
          void (compactFormat === "excel" ? handleExcelExport() : handlePdfExport());
        }}
        hidePdf={hidePdf}
      />
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 flex-wrap py-2 text-start relative">
      <p className="text-xs text-muted-foreground text-pretty">
        {titlePrefix}
        <span className="font-semibold text-foreground">{title}</span>
        {titleSuffix}
      </p>

      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label={t("reports.export.tools")}
        className="flex items-center gap-2 flex-wrap"
      >
        <ExportPdfSettingsPopover
          open={showPdfSettings}
          orientation={orientation}
          onOrientationChange={setOrientation}
          pageSize={formatSize}
          onPageSizeChange={setFormatSize}
          placement="top"
          onClose={() => {
            setShowPdfSettings(false);
            settingsButtonRef.current?.focus();
          }}
          idPrefix={settingsIdPrefix}
        />

        <Button
          onClick={handlePrint}
          variant="outline"
          data-toolbar-item
          className="flex min-h-11 items-center gap-1.5 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          type="button"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          {t("reports.export.print")}
        </Button>
        <Button
          onClick={() => {
            void handleExcelExport();
          }}
          disabled={!canExport || exporting}
          variant="outline"
          data-toolbar-item
          className="flex min-h-11 items-center gap-1.5 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          type="button"
          aria-busy={exporting}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
          {t("reports.export.excel")}
        </Button>

        {hidePdf ? null : (
          <div className="flex min-h-11 rounded-lg border border-border bg-card">
            <Button
              onClick={() => {
                void handlePdfExport();
              }}
              disabled={!canExport || exporting}
              variant="ghost"
              data-toolbar-item
              className="flex min-h-11 items-center gap-1.5 px-3 py-2 border-e border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50 rounded-s-lg cursor-pointer disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              type="button"
              aria-busy={exporting}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              {t("reports.export.pdf")}
            </Button>
            <Button
              ref={settingsButtonRef}
              onClick={() => setShowPdfSettings(!showPdfSettings)}
              variant="ghost"
              data-toolbar-item
              aria-expanded={showPdfSettings}
              aria-controls={showPdfSettings ? `${settingsIdPrefix}-pdf-settings` : undefined}
              className={`min-h-11 min-w-11 px-2 py-2 hover:bg-muted transition-colors rounded-e-lg cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${showPdfSettings ? "text-primary bg-primary/5" : "text-muted-foreground"}`}
              title={t("reports.export.settings")}
              type="button"
            >
              <SettingsIcon className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
