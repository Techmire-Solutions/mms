import React from "react";
import { sessionsTransferSchema, type SessionTransferEntity } from "@mms/contracts";
import { StandardModuleCsvImportDialog } from "@mms/fe-core/components/StandardModuleCsvImportDialog";
import { useTranslation } from "@mms/fe-core/i18n";
import { useSessionTerms } from "../hooks/useSessionTerm";

export interface SessionsCsvImportDialogProps {
  open: boolean;
  onClose: () => void;
  canWrite: boolean;
}

/** Standardized CSV import dialog for Sessions using SSOT schema. */
export function SessionsCsvImportDialog({
  open,
  onClose,
  canWrite,
}: SessionsCsvImportDialogProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const { plural: sessionPlural } = useSessionTerms();
  return (
    <StandardModuleCsvImportDialog<SessionTransferEntity>
      open={open}
      onClose={onClose}
      canWrite={canWrite}
      apiPath="/api/sessions/import"
      preflightPath="/api/sessions/import/preflight"
      schema={sessionsTransferSchema}
      title={`${t("common.import")} - ${sessionPlural}`}
    />
  );
}
