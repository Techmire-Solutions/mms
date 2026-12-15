import React from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  USERS_MODULE_MANIFEST,
  usersTransferSchema,
  type UserTransferEntity,
} from "@mms/contracts";
import { StandardModuleCsvImportDialog } from "@mms/fe-core/components/StandardModuleCsvImportDialog";
import { invalidateUsersQueries } from "../hooks/invalidateUsersQueries";

export interface UsersCsvImportDialogProps {
  open: boolean;
  onClose: () => void;
  canWrite: boolean;
}

/** Standardized CSV import dialog for Users using SSOT schema. */
export function UsersCsvImportDialog({
  open,
  onClose,
  canWrite,
}: UsersCsvImportDialogProps): React.JSX.Element | null {
  const queryClient = useQueryClient();

  return (
    <StandardModuleCsvImportDialog<UserTransferEntity>
      open={open}
      onClose={onClose}
      canWrite={canWrite}
      apiPath={`${USERS_MODULE_MANIFEST.restBasePath}/import`}
      preflightPath={`${USERS_MODULE_MANIFEST.restBasePath}/import/preflight`}
      schema={usersTransferSchema}
      navKey="page.users.title"
      onSuccess={() => {
        void invalidateUsersQueries(queryClient);
      }}
    />
  );
}
