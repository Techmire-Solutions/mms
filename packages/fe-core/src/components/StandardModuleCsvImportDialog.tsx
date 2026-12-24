import React from "react";
import type { AppTranslationKey, ImportExistingPolicy, ModuleTransferSchema } from "@mms/contracts";
import { ModuleImportDialog } from "./ModuleImportDialog";
import { useModuleCsvImportActions } from "../backgroundJobs/index.js";
import type { ModuleCsvImportSubmitRows } from "../backgroundJobs/index.js";
import type { ModuleImportPreflightBody } from "../backgroundJobs/moduleCsvImportPreflight.js";
import { useTranslation } from "../i18n/index.js";
import { useIdentityReset } from "../forms/useIdentityReset";
import type { ModuleImportClearBlankCells } from "./ModuleImportChangesPanel.js";

export interface StandardModuleCsvImportDialogProps<TRow = Record<string, unknown>> {
  open: boolean;
  onClose: () => void;
  canWrite: boolean;
  apiPath: string;
  schema?: ModuleTransferSchema<TRow>;
  navKey?: AppTranslationKey;
  title?: string;
  subtitle?: string;
  submitRows?: ModuleCsvImportSubmitRows<TRow>;
  preflightPath?: string;
  /** Custom preflight body per batch (modules whose preflight is not `{ rows }`). */
  preflightBody?: ModuleImportPreflightBody<TRow>;
  /** Enables the skip/update choice for rows that match a saved record. */
  defaultExistingPolicy?: ImportExistingPolicy;
  /** Opt out for bespoke import bodies that do not accept rowNumbers/duplicatePolicy. */
  supportsImportPolicy?: boolean;
  /** Called after the queued import job completes (invalidate module caches). */
  onSuccess?: () => void;
  /** Opt-in for blank cells to erase saved values; the module's submitter must apply it. */
  clearBlankCells?: ModuleImportClearBlankCells;
}

/**
 * Standardized module CSV import dialog SSOT.
 * Connects standard background CSV import actions to ModuleImportDialog.
 */
export function StandardModuleCsvImportDialog<TRow = Record<string, unknown>>({
  open,
  onClose,
  canWrite,
  apiPath,
  schema,
  navKey,
  title,
  subtitle,
  submitRows,
  preflightPath,
  preflightBody,
  defaultExistingPolicy,
  supportsImportPolicy,
  onSuccess,
  clearBlankCells,
}: StandardModuleCsvImportDialogProps<TRow>): React.JSX.Element | null {
  const { t } = useTranslation();

  const actions = useModuleCsvImportActions<TRow>({
    apiPath,
    schema,
    submitRows,
    preflightPath,
    ...(preflightBody ? { preflightBody } : {}),
    ...(defaultExistingPolicy ? { defaultExistingPolicy } : {}),
    supportsImportPolicy,
    onSuccess,
    // Deliberately no `onSuccess: onClose`: closing on submit success unmounted the
    // dialog before `ModuleImportDialog` could render `completedJob`, so imported /
    // failed counts were never shown (2026-11-04 review, S-01). The dialog now stays
    // open and the user closes it (or starts another import).
  });

  // The wrapper stays mounted while the dialog is closed, so hook state survived
  // and the next open restored the previous file / completed-job panel. Seed a
  // clean session on each open unless an import is still in flight (reopening
  // mid-import should keep showing its progress).
  useIdentityReset(open ? "open" : "closed", () => {
    if (open && !actions.isImporting) actions.resetState();
  });

  if (!open || !canWrite) return null;

  const resolvedTitle =
    title ?? (navKey ? `${t("common.import")} - ${t(navKey)}` : t("common.import"));
  const resolvedSubtitle = subtitle ?? t("common.import.csvOrExcelHint");

  return (
    <ModuleImportDialog<TRow>
      open={open}
      onClose={onClose}
      title={resolvedTitle}
      subtitle={resolvedSubtitle}
      canWrite={canWrite}
      actions={clearBlankCells ? { ...actions, clearBlankCells } : actions}
    />
  );
}
