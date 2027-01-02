import React from "react";
import { useTranslation } from "../i18n/index.js";

/** Progress bar shown while an import job runs (indeterminate until the first progress tick). */
export function ModuleImportProgress({
  progress,
}: {
  progress: { current: number; total: number } | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const width =
    progress && progress.total > 0
      ? `${Math.min(100, Math.round((progress.current / progress.total) * 100))}%`
      : "100%";
  return (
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
        <div className="bg-primary h-2 transition-all duration-300" style={{ width }} />
      </div>
    </div>
  );
}
