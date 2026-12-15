import React, { useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload, CheckCircle2, X } from "lucide-react";
import type { BackgroundJobRecord, ImportDuplicatePolicy } from "@mms/contracts";
import { DashedFileDropZone } from "@mms/ui/app/DashedFileDropZone";
import { Modal } from "./Modal";
import { ModuleImportFileDiagnostics } from "./ModuleImportFileDiagnostics.js";
import { ModuleImportDuplicatePolicySelect } from "./ModuleImportDuplicatePolicySelect.js";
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
    setDuplicatePolicy?: (policy: ImportDuplicatePolicy) => void;
    preflightErrors: Array<{ row: number; reason: string }>;
    preflightUnavailable: string | null;
    isPreflighting: boolean;
    isImporting: boolean;
    progress: { current: number; total: number } | null;
    completedJob: BackgroundJobRecord | null;
    handleFileSelect: (file: File) => void | Promise<void>;
    handleDownloadTemplate: () => void;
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
    preflightErrors,
    preflightUnavailable,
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
      size="md"
    >
      <div className="space-y-4 text-start">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <span className="text-xs text-muted-foreground">
            {t("module.import.downloadTemplateHint")}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadTemplate}
            className="gap-1.5 text-xs h-8 touch-target-coarse cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {t("module.import.downloadTemplateButton")}
          </Button>
        </div>

        <ModuleImportFileDiagnostics
          missingHeaders={missingHeaders}
          headerErrors={headerErrors}
          unexpectedHeaders={unexpectedHeaders}
          fileWarnings={fileWarnings}
          rowErrors={rowErrors}
        />

        {completedJob ? (
          <div className="p-4 bg-success/10 border border-success/20 rounded-lg text-xs text-success space-y-2 text-center">
            <CheckCircle2 className="w-8 h-8 mx-auto text-success" aria-hidden="true" />
            <div className="font-semibold text-sm">{completedJob.label}</div>
            {/* S-01: the dialog now stays open, so the outcome must be readable here:
                imported/total from the job progress, and the failed remainder when the
                import was partial. */}
            {completedJob.progress ? (
              <div className="space-y-0.5 text-muted-foreground" aria-live="polite">
                <p>
                  {t("module.import.importedOfTotal", {
                    imported: completedJob.progress.current,
                    total: completedJob.progress.total,
                  })}
                </p>
                {completedJob.progress.total > completedJob.progress.current ? (
                  <p className="text-destructive">
                    {t("module.import.failedRows", {
                      count: completedJob.progress.total - completedJob.progress.current,
                    })}
                  </p>
                ) : null}
                {completedJob.errors && completedJob.errors.length > 0 ? (
                  <div role="alert" className="mt-2 space-y-0.5 text-start text-destructive">
                    {completedJob.errors.slice(0, 10).map((issue, index) => (
                      <p key={`${issue.row}-${index}`} className="break-words">
                        {t("module.import.rowError", { row: issue.row, error: issue.reason })}
                      </p>
                    ))}
                    {completedJob.errors.length > 10 ? (
                      <p>
                        {t("module.import.andMoreIssues", {
                          count: completedJob.errors.length - 10,
                        })}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {completedJob.errors && completedJob.errors.length > 0 && handleDownloadFailedRows ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadFailedRows}
                  className="gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {t("module.import.downloadFailedRows")}
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={handleReset} className="cursor-pointer">
                {t("module.import.importAnother")}
              </Button>
            </div>
          </div>
        ) : parsedRows.length > 0 ? (
          <div className="p-4 bg-card border border-border rounded-lg space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-5 h-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{fileName}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("module.import.validRecords", { count: parsedRows.length })}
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

            <ModuleImportDuplicatePolicySelect
              value={duplicatePolicy}
              onChange={setDuplicatePolicy}
              disabled={isImporting}
            />
            {isPreflighting ? (
              <p role="status" className="text-xs text-muted-foreground">
                {t("module.import.validating")}
              </p>
            ) : null}
            {preflightUnavailable ? (
              <Alert tone="warning" role="status" description={preflightUnavailable} />
            ) : null}
            {preflightErrors.length > 0 ? (
              <Alert role="alert" tone="destructive" title={t("module.import.preflightBlocked")}>
                <div className="space-y-1">
                  {preflightErrors.slice(0, 5).map((issue, index) => (
                    <p key={`${issue.row}-${index}`} className="text-xs">
                      {t("module.import.rowError", { row: issue.row, error: issue.reason })}
                    </p>
                  ))}
                </div>
              </Alert>
            ) : null}
            {isImporting ? (
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{t("module.import.importing")}</span>
                  {progress && (
                    <span>
                      {progress.current} / {progress.total}
                    </span>
                  )}
                </div>
                <div className="w-full bg-muted rounded-md h-2 overflow-hidden">
                  <div
                    className="bg-primary h-2 transition-all duration-300"
                    style={{
                      width:
                        progress && progress.total > 0
                          ? `${Math.min(100, Math.round((progress.current / progress.total) * 100))}%`
                          : "100%",
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" size="sm" onClick={handleReset} className="cursor-pointer">
                  {t("module.import.changeFile")}
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => void handleStartImport()}
                  disabled={
                    missingHeaders.length > 0 ||
                    headerErrors.length > 0 ||
                    parsedRows.length === 0 ||
                    preflightErrors.length > 0 ||
                    isPreflighting
                  }
                  className="gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  {t("module.import.importRecords", { count: parsedRows.length })}
                </Button>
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
