import React from "react";
import { messagingTransferSchema, type MessagingTransferEntity } from "@mms/contracts";
import { StandardModuleCsvImportDialog } from "@mms/fe-core/components/StandardModuleCsvImportDialog";

export interface MessagingCsvImportDialogProps {
  open: boolean;
  onClose: () => void;
  canWrite: boolean;
}

/** Standardized CSV import dialog for Messaging using SSOT schema. */
export function MessagingCsvImportDialog({
  open,
  onClose,
  canWrite,
}: MessagingCsvImportDialogProps): React.JSX.Element | null {
  return (
    <StandardModuleCsvImportDialog<MessagingTransferEntity>
      open={open}
      onClose={onClose}
      canWrite={canWrite}
      apiPath="/api/messaging/import"
      preflightPath="/api/messaging/import/preflight"
      schema={messagingTransferSchema}
      navKey="nav.messaging"
    />
  );
}
