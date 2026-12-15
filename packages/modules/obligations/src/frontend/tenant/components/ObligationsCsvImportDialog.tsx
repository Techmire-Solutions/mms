import React from "react";
import { obligationsTransferSchema, type ObligationTransferEntity } from "@mms/contracts";
import { StandardModuleCsvImportDialog } from "@mms/fe-core/components/StandardModuleCsvImportDialog";

export interface ObligationsCsvImportDialogProps {
  open: boolean;
  onClose: () => void;
  canWrite: boolean;
}

/** Standardized CSV import dialog for Obligations using SSOT schema. */
export function ObligationsCsvImportDialog({
  open,
  onClose,
  canWrite,
}: ObligationsCsvImportDialogProps): React.JSX.Element | null {
  return (
    <StandardModuleCsvImportDialog<ObligationTransferEntity>
      open={open}
      onClose={onClose}
      canWrite={canWrite}
      apiPath="/api/obligations/import"
      preflightPath="/api/obligations/import/preflight"
      schema={obligationsTransferSchema}
      navKey="nav.obligations"
    />
  );
}
