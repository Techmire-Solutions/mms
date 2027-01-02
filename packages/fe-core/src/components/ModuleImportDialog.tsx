import React, { useRef, useState } from "react";
import { Download, FileSpreadsheet, RotateCcw, Upload, X } from "lucide-react";
import type {
  BackgroundJobRecord,
  ImportDuplicatePolicy,
  ImportExistingMatch,
  ImportExistingPolicy,
} from "@mms/contracts";
import { DashedFileDropZone } from "@mms/ui/app/DashedFileDropZone";
import { Modal } from "./Modal";
import { ModuleImportFileDiagnostics } from "./ModuleImportFileDiagnostics.js";
import { ModuleImportCompletedPanel } from "./ModuleImportCompletedPanel.js";
import { ModuleImportDuplicatePolicySelect } from "./ModuleImportDuplicatePolicySelect.js";
import { ModuleImportProgress } from "./ModuleImportProgress.js";
import { ModuleImportReviewPanel } from "./ModuleImportReviewPanel.js";
import type { ModuleImportClearBlankCells } from "./ModuleImportChangesPanel.js";
import {
  describeModuleImportPlan,
  moduleImportPlanWrites,
  planModuleImport,
} from "./moduleImportPlan.js";
import { Alert } from "@mms/ui";
import { Button } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";

export interface ModuleImportDialogProps<TRow = Record<string, unknown>> {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  canWrite: boolean;
  actions: {
    fileName: string;
    parsedRows: TRow[];
    missingHeaders: string[];
    headerErrors?: string[];
    unexpectedHeaders?: string[];
    fileWarnings?: string[];
    rowErrors: Array<{ row: number; error: string }>;
    /** Shared schema-backed route supports rowNumbers/duplicatePolicy in the import body. */
    duplicatePolicy?: ImportDuplicatePolicy;
    /** False hides the duplicate-row choice for a file that repeats no row. */
    hasDuplicateRows?: boolean;
    setDuplicatePolicy?: (policy: ImportDuplicatePolicy) => void;
    preflightErrors: Array<{ row: number; reason: string }>;
    existingMatches?: ImportExistingMatch[]; // rows matching a saved record (preflight)
    existingPolicy?: ImportExistingPolicy;
    setExistingPolicy?: (policy: ImportExistingPolicy) => void;
    clearBlankCells?: ModuleImportClearBlankCells;
    parsedRowNumbers?: number[];
    previewColumns?: Array<{ key: string; header: string }>;
    preflightUnavailable: string | null;
    /** Re-runs a failed server check; the import stays blocked until one succeeds. */
    retryPreflight?: () => void;
    isPreflighting: boolean;
    isImporting: boolean;
    progress: { current: number; total: number } | null;
    completedJob: BackgroundJobRecord | null;
    handleFileSelect: (file: File) => void | Promise<void>;
    handleDownloadTemplate: (format?: "xlsx" | "csv") => void;
    handleDownloadFailedRows?: () => void;
    handleStartImport: () => void | Promise<void>;
    resetState: () => void;
  };
}

export function ModuleImportDialog<TRow = Record<string, unknown>>({
  open,
  onClose,
  title,
  subtitle,
  canWrite,
  actions,
}: ModuleImportDialogProps<TRow>): React.JSX.Element | null {
  const { t } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open || !canWrite) return null;

  const {
    fileName,
    parsedRows,
    missingHeaders,
    headerErrors = [],
    unexpectedHeaders = [],
    fileWarnings = [],
    rowErrors,
    duplicatePolicy,
    setDuplicatePolicy,
    hasDuplicateRows,
    preflightErrors,
    existingMatches = [],
    existingPolicy,
    setExistingPolicy,
    parsedRowNumbers = [],
    previewColumns = [],
    preflightUnavailable,
    retryPreflight,
    isPreflighting,
    isImporting,
    progress,
    completedJob,
    handleFileSelect,
    handleDownloadTemplate,
    handleDownloadFailedRows,
    handleStartImport,
    resetState,
  } = actions;
  const importPlan = planModuleImport({
    rowCount: parsedRows.length,
    preflightErrors,
    existingMatches,
    existingPolicy,
  });

  const handleReset = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    resetState();
  };

  const onFiles = (files: FileList | null) => {
    if (files && files.length > 0) {
      void handleFileSelect(files[0]);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      icon={Upload}
      title={title}
      subtitle={subtitle ?? t("module.import.subtitle")}
      size="xl"
    >
      <div className="space-y-4 text-start">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
          <span className="text-xs text-muted-foreground">
            {t("module.import.downloadTemplateHint")}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleDownloadTemplate("xlsx")}
              className="gap-1.5 text-xs h-8 touch-target-coarse cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {t("module.import.downloadExcelTemplate")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDownloadTemplate("csv")}
              className="gap-1.5 text-xs h-8 touch-target-coarse cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {t("module.import.downloadCsvTemplate")}
            </Button>
          </div>
        </div>

        <ModuleImportFileDiagnostics
          missingHeaders={missingHeaders}
          headerErrors={headerErrors}
          unexpectedHeaders={unexpectedHeaders}
          fileWarnings={fileWarnings}
          rowErrors={rowErrors}
        />

        {completedJob ? (
          <ModuleImportCompletedPanel
            job={completedJob}
            fileRowErrors={rowErrors}
            onDownloadFailedRows={handleDownloadFailedRows}
            onImportAnother={handleReset}
          />
        ) : parsedRows.length > 0 ? (
          <div className="p-4 bg-card border border-border rounded-lg space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-5 h-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{fileName}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("module.import.rowsRead", { count: parsedRows.length })}
                  </p>
                </div>
              </div>
              {!isImporting ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleReset}
                  aria-label={t("module.import.changeFile")}
                  title={t("module.import.changeFile")}
                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            {hasDuplicateRows !== false ? (
              <ModuleImportDuplicatePolicySelect
                value={duplicatePolicy}
                onChange={setDuplicatePolicy}
                disabled={isImporting}
              />
            ) : null}
            {isPreflighting ? (
              <p role="status" className="text-xs text-muted-foreground">
                {t("module.import.validating")}
              </p>
            ) : null}
            {preflightUnavailable ? (
              <Alert tone="warning" role="status" description={preflightUnavailable} />
            ) : null}
            {/* Without the check every row would read "New": show nothing until a retry works. */}
            {!isPreflighting && !preflightUnavailable ? (
              <ModuleImportReviewPanel
                parsedRows={parsedRows}
                parsedRowNumbers={parsedRowNumbers}
                previewColumns={previewColumns}
                fileRowErrors={rowErrors}
                preflightErrors={preflightErrors}
                existingMatches={existingMatches}
                existingPolicy={existingPolicy}
                setExistingPolicy={setExistingPolicy}
                disabled={isImporting}
                onDownloadReport={handleDownloadFailedRows}
                hasDuplicateRows={hasDuplicateRows === true}
                clearBlankCells={actions.clearBlankCells}
              />
            ) : null}
            {isImporting ? (
              <ModuleImportProgress progress={progress} />
            ) : (
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={handleReset} className="cursor-pointer">
                  {t("module.import.changeFile")}
                </Button>
                {preflightUnavailable ? (
                  <Button
                    size="sm"
                    onClick={retryPreflight}
                    disabled={!retryPreflight}
                    className="gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    {t("common.retry")}
                  </Button>
                ) : (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => void handleStartImport()}
                    disabled={
                      missingHeaders.length > 0 ||
                      headerErrors.length > 0 ||
                      // Nothing would be created or updated (all rows fail or are skipped).
                      !moduleImportPlanWrites(importPlan) ||
                      isPreflighting
                    }
                    className="gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    {describeModuleImportPlan(importPlan, t)}
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          <DashedFileDropZone
            isDragging={isDragging}
            onDraggingChange={setIsDragging}
            onFiles={onFiles}
            fileInputRef={fileInputRef}
            icon={Upload}
            title={t("module.import.dropHere")}
            description={t("module.import.dropDescription")}
            inputAriaLabel={t("module.import.inputAria")}
            inputId="module-csv-file-input"
            inputName="file"
            accept=".csv,text/csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="bg-card cursor-pointer"
          />
        )}
      </div>
    </Modal>
  );
}
