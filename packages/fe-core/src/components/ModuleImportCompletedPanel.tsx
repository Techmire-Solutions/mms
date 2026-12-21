import React from "react";
import { CheckCircle2, Download } from "lucide-react";
import type { BackgroundJobRecord } from "@mms/contracts";
import { Button } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";
import { summarizeModuleImportOutcome } from "./moduleImportOutcome.js";

const MAX_LISTED_ISSUES = 10;

export interface ModuleImportCompletedPanelProps {
  job: BackgroundJobRecord;
  /** File-check rejections (never uploaded); counted with the server failures. */
  fileRowErrors: Array<{ row: number; error: string }>;
  onDownloadFailedRows?: () => void;
  onImportAnother: () => void;
}

/** Terminal import outcome: one failed count that matches the warnings, with a reason per row. */
export function ModuleImportCompletedPanel({
  job,
  fileRowErrors,
  onDownloadFailedRows,
  onImportAnother,
}: ModuleImportCompletedPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const outcome = summarizeModuleImportOutcome(job, fileRowErrors);
  const heading =
    outcome && (outcome.skipped > 0 || outcome.duplicates > 0)
      ? t("module.import.completedSummary", {
          imported: outcome.imported,
          total: outcome.total,
          failed: outcome.failed,
        })
      : job.label;

  return (
    <div className="p-4 bg-success/10 border border-success/20 rounded-lg text-xs text-success space-y-2 text-center">
      <CheckCircle2 className="w-8 h-8 mx-auto text-success" aria-hidden="true" />
      <div className="font-semibold text-sm">{heading}</div>
      {outcome ? (
        <div className="space-y-0.5 text-muted-foreground" aria-live="polite">
          <p>
            {t("module.import.importedOfTotal", {
              imported: outcome.imported,
              total: outcome.total,
            })}
          </p>
          {outcome.added !== undefined && outcome.updated !== undefined ? (
            <p>
              {t("module.import.addedUpdated", {
                added: outcome.added,
                updated: outcome.updated,
              })}
            </p>
          ) : null}
          {outcome.duplicates > 0 ? (
            <p className="text-warning">
              {t("module.import.duplicatesSkipped", { count: outcome.duplicates })}
            </p>
          ) : null}
          {outcome.duplicateIssues.length > 0 ? (
            <div role="status" className="mt-2 space-y-0.5 text-start text-warning">
              {outcome.duplicateIssues.slice(0, MAX_LISTED_ISSUES).map((issue) => (
                <p key={`dup-${issue.row}`} className="break-words">
                  {t("module.import.rowError", { row: issue.row, error: issue.reason })}
                </p>
              ))}
              {outcome.duplicateIssues.length > MAX_LISTED_ISSUES ? (
                <p>
                  {t("module.import.andMoreIssues", {
                    count: outcome.duplicateIssues.length - MAX_LISTED_ISSUES,
                  })}
                </p>
              ) : null}
            </div>
          ) : null}
          {outcome.failed > 0 ? (
            <p className="text-destructive">
              {t("module.import.failedRows", { count: outcome.failed })}
            </p>
          ) : null}
          {outcome.skipped > 0 ? (
            <p className="text-destructive">
              {t("module.import.skippedRows", { count: outcome.skipped })}
            </p>
          ) : null}
          {outcome.issues.length > 0 ? (
            <div role="alert" className="mt-2 space-y-0.5 text-start text-destructive">
              {outcome.issues.slice(0, MAX_LISTED_ISSUES).map((issue) => (
                <p key={`${issue.row}-${issue.reason}`} className="break-words">
                  {t("module.import.rowError", { row: issue.row, error: issue.reason })}
                </p>
              ))}
              {outcome.issues.length > MAX_LISTED_ISSUES ? (
                <p>
                  {t("module.import.andMoreIssues", {
                    count: outcome.issues.length - MAX_LISTED_ISSUES,
                  })}
                </p>
              ) : null}
            </div>
          ) : null}
          {outcome.undetailed > 0 ? (
            <p className="text-destructive">
              {t("module.import.failedWithoutDetail", { count: outcome.undetailed })}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {job.errors && job.errors.length > 0 && onDownloadFailedRows ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onDownloadFailedRows}
            className="gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {t("module.import.downloadErrorReport")}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" onClick={onImportAnother} className="cursor-pointer">
          {t("module.import.importAnother")}
        </Button>
      </div>
    </div>
  );
}
