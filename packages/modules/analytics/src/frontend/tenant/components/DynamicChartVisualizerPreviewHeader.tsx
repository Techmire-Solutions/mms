import React from "react";
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Image,
  Pin,
  PinOff,
  Printer,
  Settings,
} from "lucide-react";
import { Button } from "@mms/ui";
import { ExportPdfSettingsPopover } from "@mms/fe-core/components/ExportPdfSettingsPopover";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { getCollectionLabel, getFieldLabel } from "../lib/reportMetadata";
import type { CollectionMeta } from "./dynamicChartVisualizerTypes";

interface VisualizerPreviewHeaderProps {
  title: string;
  collectionKey: string;
  xAxisField: string;
  activeMeta: CollectionMeta;
  showPdfSettings: boolean;
  pdfOrientation: "p" | "l";
  pdfFormat: string;
  isPinned: boolean;
  canPin: boolean;
  onSaveVisual?: () => void;
  onClose?: () => void;
  onTogglePin: () => void;
  onPrint?: () => void;
  onExportPng: () => void;
  onExportExcel: () => void;
  onExportPdf: () => void;
  onTogglePdfSettings: () => void;
  onPdfOrientationChange: (value: "p" | "l") => void;
  onPdfFormatChange: (value: string) => void;
  t: TranslationFunction;
}

export function VisualizerPreviewHeader({
  title,
  collectionKey,
  xAxisField,
  activeMeta,
  showPdfSettings,
  pdfOrientation,
  pdfFormat,
  isPinned,
  canPin,
  onSaveVisual,
  onClose,
  onTogglePin,
  onPrint,
  onExportPng,
  onExportExcel,
  onExportPdf,
  onTogglePdfSettings,
  onPdfOrientationChange,
  onPdfFormatChange,
  t,
}: VisualizerPreviewHeaderProps): React.JSX.Element {
  const activeField = activeMeta.fields.find((field) => field.value === xAxisField);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-4">
      <div className="min-w-0 space-y-1">
        <h3 className="text-base font-black text-foreground tracking-tight leading-none">
          {title}
        </h3>
        <p className="text-xs text-muted-foreground font-black uppercase tracking-widest">
          {t("reports.visualizer.sourceSubtitle", {
            source: getCollectionLabel(collectionKey, activeMeta.name, t),
            axis: getFieldLabel(xAxisField, activeField?.label || xAxisField, t),
          })}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {onSaveVisual && (
          <Button
            type="button"
            variant="capsPrimary"
            size="caps"
            onClick={onSaveVisual}
            className="shadow-md shadow-primary/15 border border-primary/50 bg-primary text-primary-foreground"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {t("reports.visualizer.saveVisual")}
          </Button>
        )}

        {onClose && (
          <Button type="button" variant="capsOutline" size="caps" onClick={onClose}>
            {t("reports.visualizer.cancel")}
          </Button>
        )}

        {canPin && (
          <Button
            type="button"
            variant={isPinned ? "capsSuccess" : "capsOutline"}
            size="caps"
            onClick={onTogglePin}
            className={isPinned ? "shadow-md shadow-success/5" : undefined}
          >
            {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            {isPinned
              ? t("reports.visualizer.pinnedToHome")
              : t("reports.visualizer.pinToDashboard")}
          </Button>
        )}

        <div className="flex items-center gap-1.5 relative">
          <ExportPdfSettingsPopover
            open={showPdfSettings}
            orientation={pdfOrientation}
            onOrientationChange={onPdfOrientationChange}
            pageSize={pdfFormat}
            onPageSizeChange={onPdfFormatChange}
            placement="bottom"
            onClose={onTogglePdfSettings}
            idPrefix="preview-pdf"
          />

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => (onPrint ? onPrint() : window.print())}
            className="min-h-11 min-w-11 bg-card/60 hover:bg-muted border border-border/50 text-muted-foreground hover:text-foreground rounded-xl shadow-none cursor-pointer"
            title={t("reports.visualizer.printReport")}
            aria-label={t("reports.visualizer.printReport")}
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onExportExcel}
            className="min-h-11 min-w-11 bg-card/60 hover:bg-muted border border-border/50 text-muted-foreground hover:text-foreground rounded-xl shadow-none cursor-pointer"
            title={t("reports.visualizer.exportExcel")}
            aria-label={t("reports.visualizer.exportExcel")}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-success" aria-hidden="true" />
          </Button>

          <div className="flex bg-card/60 border border-border/50 rounded-xl overflow-x-auto p-0.5 items-center">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onExportPng}
              className="min-h-11 min-w-11 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg shadow-none cursor-pointer"
              title={t("reports.visualizer.exportPng")}
              aria-label={t("reports.visualizer.exportPng")}
            >
              <Image className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onExportPdf}
              className="min-h-11 min-w-11 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg shadow-none cursor-pointer"
              title={t("reports.visualizer.exportPdf")}
              aria-label={t("reports.visualizer.exportPdf")}
            >
              <FileText className="w-3.5 h-3.5 text-destructive" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onTogglePdfSettings}
              aria-expanded={showPdfSettings}
              aria-controls={showPdfSettings ? "preview-pdf-pdf-settings" : undefined}
              className={`min-h-11 min-w-11 hover:bg-muted rounded-lg shadow-none cursor-pointer ${showPdfSettings ? "text-primary bg-primary/10" : "text-muted-foreground"}`}
              title={t("reports.visualizer.pdfSettings")}
              aria-label={t("reports.visualizer.pdfSettings")}
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
