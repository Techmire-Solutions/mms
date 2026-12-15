import React from "react";
import { AlertCircle } from "lucide-react";
import { useTranslation } from "../i18n/index.js";

export interface ModuleImportFileDiagnosticsProps {
  missingHeaders: string[];
  headerErrors?: string[];
  unexpectedHeaders?: string[];
  fileWarnings?: string[];
  rowErrors: Array<{ row: number; error: string }>;
}

/** File-level import diagnostics shared by every manifest-backed import dialog. */
export function ModuleImportFileDiagnostics({
  missingHeaders,
  headerErrors = [],
  unexpectedHeaders = [],
  fileWarnings = [],
  rowErrors,
}: ModuleImportFileDiagnosticsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <>
      {missingHeaders.length > 0 && (
        <div
          role="alert"
          className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive space-y-1"
        >
          <div className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" aria-hidden="true" />
            {t("module.import.missingColumns")}
          </div>
          <p>{missingHeaders.join(", ")}</p>
        </div>
      )}

      {headerErrors.length > 0 && (
        <div
          role="alert"
          className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive max-h-32 overflow-y-auto space-y-1"
        >
          <div className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" aria-hidden="true" />
            {t("module.import.headerErrors")}
          </div>
          {headerErrors.map((error, index) => (
            <p key={`${error}-${index}`} className="break-words">
              {error}
            </p>
          ))}
        </div>
      )}

      {unexpectedHeaders.length > 0 && (
        <div
          role="status"
          className="p-3 bg-warning/10 border border-warning/20 rounded-lg text-xs text-warning space-y-1"
        >
          <div className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" aria-hidden="true" />
            {t("module.import.unexpectedColumns", {
              columns: unexpectedHeaders.join(", "),
            })}
          </div>
        </div>
      )}

      {fileWarnings.length > 0 && (
        <div
          role="status"
          className="p-3 bg-warning/10 border border-warning/20 rounded-lg text-xs text-warning space-y-1"
        >
          {fileWarnings.map((warning, index) => (
            <p key={`${warning}-${index}`} className="break-words">
              {warning}
            </p>
          ))}
        </div>
      )}

      {rowErrors.length > 0 && (
        <div
          role="alert"
          className="p-3 bg-warning/10 border border-warning/20 rounded-lg text-xs text-warning max-h-32 overflow-y-auto space-y-1"
        >
          <div className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" aria-hidden="true" />
            {t("module.import.formattingWarnings", { count: rowErrors.length })}
          </div>
          {rowErrors.slice(0, 5).map((err, idx) => (
            <p key={idx}>{t("module.import.rowError", { row: err.row, error: err.error })}</p>
          ))}
          {rowErrors.length > 5 && (
            <p>{t("module.import.andMoreIssues", { count: rowErrors.length - 5 })}</p>
          )}
        </div>
      )}
    </>
  );
}
