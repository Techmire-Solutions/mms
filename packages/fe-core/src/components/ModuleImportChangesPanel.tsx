import React, { useId } from "react";
import type { ImportExistingMatch } from "@mms/contracts";
import { Alert, Label, Switch } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";

/** Server suffix on a field the file left blank while the saved record has a value. */
const EMPTIED_SUFFIX = "(emptied)";

/** Opt-in that lets blank cells erase the saved values they empty (off by default). */
export interface ModuleImportClearBlankCells {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export interface ModuleImportChangesPanelProps {
  changedMatches: ImportExistingMatch[];
  clearBlankCells?: ModuleImportClearBlankCells;
  disabled: boolean;
}

/**
 * Every row whose saved record differs from the file, with the fields that differ, plus the
 * opt-in that makes blank cells erase saved values when the rows are updated.
 */
export function ModuleImportChangesPanel({
  changedMatches,
  clearBlankCells,
  disabled,
}: ModuleImportChangesPanelProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const switchId = useId();
  if (changedMatches.length === 0) return null;
  const hasEmptied = changedMatches.some((match) =>
    match.changes?.some((field) => field.endsWith(EMPTIED_SUFFIX)),
  );

  return (
    <div className="space-y-2">
      <Alert tone="info" role="status" title={t("module.import.review.changesTitle")}>
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {changedMatches.map((match) => (
            <li key={`${match.row}-${match.existingId}`} className="text-xs">
              {t("module.import.review.changedRow", {
                row: match.row,
                name: match.existingLabel,
                fields: (match.changes ?? []).join(", "),
              })}
            </li>
          ))}
        </ul>
      </Alert>
      {hasEmptied && clearBlankCells ? (
        <div className="flex items-start gap-3 rounded-md border border-border p-3">
          <Switch
            id={switchId}
            checked={clearBlankCells.checked}
            onCheckedChange={clearBlankCells.onChange}
            disabled={disabled}
          />
          <div className="space-y-1">
            <Label htmlFor={switchId} className="cursor-pointer">
              {t("module.import.review.clearBlankCells")}
            </Label>
            <p className="text-xs text-muted-foreground">
              {clearBlankCells.checked
                ? t("module.import.review.clearBlankCellsOn")
                : t("module.import.review.clearBlankCellsOff")}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
