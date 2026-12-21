import type { ImportExistingMatch, ImportExistingPolicy } from "@mms/contracts";
import type { TranslationFunction } from "../i18n/types.js";

/** What confirming an import will do with each parsed row, from the preflight result. */
export interface ModuleImportPlan {
  /** Rows that will be created. */
  newCount: number;
  /** Valid rows that match a saved record. */
  existingCount: number;
  /** Rows the server or the file check rejected. */
  errorCount: number;
  /** Existing-match rows that will be written (update policy) or skipped. */
  updateCount: number;
  skipCount: number;
}

export function planModuleImport(options: {
  rowCount: number;
  preflightErrors: ReadonlyArray<{ row: number }>;
  existingMatches: readonly ImportExistingMatch[];
  existingPolicy?: ImportExistingPolicy;
  fileRejectedCount?: number;
}): ModuleImportPlan {
  const invalidRows = new Set(options.preflightErrors.map((issue) => issue.row));
  const existingCount = options.existingMatches.filter(
    (match) => !invalidRows.has(match.row),
  ).length;
  const newCount = Math.max(0, options.rowCount - invalidRows.size - existingCount);
  // Without a policy the import route keeps its legacy behaviour and updates matched records.
  const updating = options.existingPolicy !== "skip";
  return {
    newCount,
    existingCount,
    errorCount: invalidRows.size + (options.fileRejectedCount ?? 0),
    updateCount: updating ? existingCount : 0,
    skipCount: updating ? 0 : existingCount,
  };
}

/** Confirm-button text that says what will happen, e.g. "Import 2 new, skip 1 already saved". */
export function describeModuleImportPlan(plan: ModuleImportPlan, t: TranslationFunction): string {
  if (plan.newCount === 0 && plan.updateCount === 0) return t("module.import.nothingToImport");
  if (plan.updateCount > 0) {
    return plan.newCount > 0
      ? t("module.import.importPlanUpdate", { count: plan.newCount, updated: plan.updateCount })
      : t("module.import.updateRecords", { count: plan.updateCount });
  }
  if (plan.skipCount > 0) {
    return t("module.import.importPlanSkip", { count: plan.newCount, skipped: plan.skipCount });
  }
  return t("module.import.importRecords", { count: plan.newCount });
}

/** Whether confirming would write anything. */
export function moduleImportPlanWrites(plan: ModuleImportPlan): boolean {
  return plan.newCount + plan.updateCount > 0;
}
