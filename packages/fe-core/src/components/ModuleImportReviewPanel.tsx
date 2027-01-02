import React, { useId, useMemo } from "react";
import { Download } from "lucide-react";
import type { ImportExistingMatch, ImportExistingPolicy } from "@mms/contracts";
import {
  Alert,
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mms/ui";
import { useTranslation } from "../i18n/index.js";
import { planModuleImport } from "./moduleImportPlan.js";
import { ModuleImportPreviewTable, type ModuleImportRowState } from "./ModuleImportPreviewTable.js";
import {
  ModuleImportChangesPanel,
  type ModuleImportClearBlankCells,
} from "./ModuleImportChangesPanel.js";

const MAX_LISTED = 5;

export interface ModuleImportReviewPanelProps<TRow> {
  parsedRows: TRow[];
  parsedRowNumbers: number[];
  previewColumns: Array<{ key: string; header: string }>;
  fileRowErrors: Array<{ row: number; error: string }>;
  preflightErrors: Array<{ row: number; reason: string }>;
  existingMatches: ImportExistingMatch[];
  existingPolicy?: ImportExistingPolicy;
  setExistingPolicy?: (policy: ImportExistingPolicy) => void;
  disabled: boolean;
  onDownloadReport?: () => void;
  /** The file repeats a row: the download then lists the repeats too. */
  hasDuplicateRows?: boolean;
  /** Opt-in for blank cells to erase saved values (modules whose import supports it). */
  clearBlankCells?: ModuleImportClearBlankCells | undefined;
}

/**
 * Import review before confirmation: counts of new, duplicate and invalid rows, the saved record
 * each duplicate matches with the skip/update choice, the rows that will fail, an error report
 * download and a preview of the first rows.
 */
export function ModuleImportReviewPanel<TRow>({
  parsedRows,
  parsedRowNumbers,
  previewColumns,
  fileRowErrors,
  preflightErrors,
  existingMatches,
  existingPolicy,
  setExistingPolicy,
  disabled,
  onDownloadReport,
  hasDuplicateRows = false,
  clearBlankCells,
}: ModuleImportReviewPanelProps<TRow>): React.JSX.Element {
  const { t } = useTranslation();
  const policyId = useId();
  const rowStates = useMemo(() => {
    const states = new Map<number, ModuleImportRowState>();
    for (const match of existingMatches) {
      states.set(match.row, match.changes?.length ? "changed" : "existing");
    }
    for (const issue of preflightErrors) states.set(issue.row, "error");
    return states;
  }, [existingMatches, preflightErrors]);
  // Changed rows get their own tile and list; the saved-record list names the untouched ones.
  const changedMatches = useMemo(
    () => existingMatches.filter((match) => match.changes?.length),
    [existingMatches],
  );
  const listedMatches = useMemo(
    () => existingMatches.filter((match) => !match.changes?.length),
    [existingMatches],
  );
  const comparesChanges = existingMatches.some((match) => match.changes !== undefined);
  const changedCount = changedMatches.length;
  const { newCount, existingCount, errorCount } = planModuleImport({
    rowCount: parsedRows.length,
    preflightErrors,
    existingMatches,
    existingPolicy,
    fileRejectedCount: new Set(fileRowErrors.filter((i) => i.row > 0).map((i) => i.row)).size,
  });

  return (
    <div className="space-y-3">
      <ul
        className={`grid gap-2 text-center ${comparesChanges ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}
        aria-live="polite"
      >
        <li className="rounded-md border border-border bg-success/10 p-2">
          <p className="text-lg font-semibold text-success">{newCount}</p>
          <p className="text-xs text-muted-foreground">{t("module.import.review.new")}</p>
        </li>
        <li className="rounded-md border border-border bg-warning/10 p-2">
          <p className="text-lg font-semibold text-warning">{existingCount}</p>
          <p className="text-xs text-muted-foreground">{t("module.import.review.existing")}</p>
        </li>
        {comparesChanges ? (
          <li className="rounded-md border border-border bg-info/10 p-2">
            <p className="text-lg font-semibold text-info">{changedCount}</p>
            <p className="text-xs text-muted-foreground">{t("module.import.review.changes")}</p>
          </li>
        ) : null}
        <li className="rounded-md border border-border bg-destructive/10 p-2">
          <p className="text-lg font-semibold text-destructive">{errorCount}</p>
          <p className="text-xs text-muted-foreground">{t("module.import.review.errors")}</p>
        </li>
      </ul>

      <ModuleImportChangesPanel
        changedMatches={changedMatches}
        {...(clearBlankCells ? { clearBlankCells } : {})}
        disabled={disabled}
      />

      {existingCount > 0 && listedMatches.length > 0 ? (
        <Alert tone="warning" role="status" title={t("module.import.review.existingTitle")}>
          <div className="space-y-1">
            {listedMatches.slice(0, MAX_LISTED).map((match) => (
              <p key={`${match.row}-${match.existingId}`} className="text-xs">
                {t("module.import.review.existingRow", {
                  row: match.row,
                  name: match.existingLabel,
                  field: match.matchedOn,
                })}
              </p>
            ))}
            {listedMatches.length > MAX_LISTED ? (
              <p className="text-xs">
                {t("module.import.andMoreIssues", { count: listedMatches.length - MAX_LISTED })}
              </p>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {existingCount > 0 && existingPolicy && setExistingPolicy ? (
        <div className="space-y-1">
          <Label htmlFor={policyId}>{t("module.import.existingPolicy")}</Label>
          <Select
            value={existingPolicy}
            onValueChange={(next) => {
              if (next === "skip" || next === "update") setExistingPolicy(next);
            }}
            disabled={disabled}
          >
            <SelectTrigger
              id={policyId}
              className="h-11 min-h-11 w-full text-sm touch-target-coarse"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="skip">{t("module.import.existingPolicySkip")}</SelectItem>
              <SelectItem value="update">{t("module.import.existingPolicyUpdate")}</SelectItem>
            </SelectContent>
          </Select>
          {existingPolicy === "skip" && changedCount > 0 ? (
            <p className="text-xs text-warning" role="status">
              {t("module.import.review.changedSkipHint", { count: changedCount })}
            </p>
          ) : null}
        </div>
      ) : null}

      {preflightErrors.length > 0 ? (
        <Alert role="alert" tone="destructive" title={t("module.import.review.errorsTitle")}>
          <div className="space-y-1">
            {preflightErrors.slice(0, MAX_LISTED).map((issue, index) => (
              <p key={`${issue.row}-${index}`} className="text-xs">
                {t("module.import.rowError", { row: issue.row, error: issue.reason })}
              </p>
            ))}
            {preflightErrors.length > MAX_LISTED ? (
              <p className="text-xs">
                {t("module.import.andMoreIssues", { count: preflightErrors.length - MAX_LISTED })}
              </p>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {(errorCount > 0 || existingCount > 0 || hasDuplicateRows) && onDownloadReport ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onDownloadReport}
          className="gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {existingCount > 0 || hasDuplicateRows
            ? t("module.import.downloadRowsToCheck")
            : t("module.import.downloadErrorReport")}
        </Button>
      ) : null}

      <ModuleImportPreviewTable
        rows={parsedRows}
        rowNumbers={parsedRowNumbers}
        columns={previewColumns}
        rowStates={rowStates}
      />
    </div>
  );
}
