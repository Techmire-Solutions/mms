import React from "react";
import { PlatformWorkspaceDeleteDialog } from "@/platform/features/workspaces/components/PlatformWorkspaceDeleteDialog";
import { PlatformWorkspaceModulesDialog } from "@/platform/features/workspaces/components/PlatformWorkspaceModulesDialog";
import { PlatformWorkspaceResetPasswordDialog } from "@/platform/features/workspaces/components/PlatformWorkspaceResetPasswordDialog";
import { PlatformWorkspaceCreateAdminDialog } from "@/platform/features/workspaces/components/PlatformWorkspaceCreateAdminDialog";
import { PlatformWorkspaceRenameDialog } from "@/platform/features/workspaces/components/PlatformWorkspaceRenameDialog";
import {
  useResetWorkspaceAdminPassword,
  useCreateWorkspaceAdmin,
} from "@/platform/features/workspaces/hooks/usePlatformWorkspaces";
import { useRenameWorkspace } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceListMutations";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { EntityDescriptorSections } from "@mms/fe-core/components/EntityDescriptorSections";
import type { EntityDescriptor } from "@mms/fe-core/components/entityRegistryTypes";
import type { PlatformWorkspaceRow as PlatformWorkspaceRowData } from "@mms/contracts";
import type { useWorkspaceDeleteState } from "@/platform/features/workspaces/hooks/useWorkspaceDeleteState";
import type { usePlatformWorkspaceModalState } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceModalState";

export interface PlatformWorkspaceDialogsProps {
  appDomain: string;
  deleteState: ReturnType<typeof useWorkspaceDeleteState>;
  modalState: ReturnType<typeof usePlatformWorkspaceModalState>;
  descriptor?: EntityDescriptor<PlatformWorkspaceRowData>;
}

export function PlatformWorkspaceDialogs({
  appDomain,
  deleteState,
  modalState,
  descriptor,
}: PlatformWorkspaceDialogsProps): React.JSX.Element {
  const {
    confirmOpen,
    setConfirmOpen,
    targetWorkspace,
    password,
    setPassword,
    confirmSubdomain,
    setConfirmSubdomain,
    passwordError,
    deletePending,
    handleDelete: onDelete,
  } = deleteState;

  const {
    modulesOpen,
    setModulesOpen,
    targetModulesWorkspace,
    resetPasswordOpen,
    setResetPasswordOpen,
    targetResetWorkspace,
    createAdminOpen,
    setCreateAdminOpen,
    targetCreateWorkspace,
    renameOpen,
    setRenameOpen,
    targetRenameWorkspace,
  } = modalState;

  const resetAdminPasswordMutation = useResetWorkspaceAdminPassword();
  const createAdminMutation = useCreateWorkspaceAdmin();
  const renameWorkspaceMutation = useRenameWorkspace();
  const inspect = modalState.inspectWorkspace;

  return (
    <>
      {targetWorkspace ? (
        <PlatformWorkspaceDeleteDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          workspace={targetWorkspace}
          appDomain={appDomain}
          password={password}
          onPasswordChange={setPassword}
          confirmSubdomain={confirmSubdomain}
          onConfirmSubdomainChange={setConfirmSubdomain}
          passwordError={passwordError}
          deletePending={deletePending}
          onConfirm={onDelete}
        />
      ) : null}

      {targetModulesWorkspace ? (
        <PlatformWorkspaceModulesDialog
          workspace={targetModulesWorkspace}
          open={modulesOpen}
          onOpenChange={setModulesOpen}
        />
      ) : null}

      {targetResetWorkspace ? (
        <PlatformWorkspaceResetPasswordDialog
          open={resetPasswordOpen}
          onOpenChange={setResetPasswordOpen}
          workspace={targetResetWorkspace}
          resetPending={resetAdminPasswordMutation.isPending}
          onConfirm={async (subdomain, data) => {
            const res = await resetAdminPasswordMutation.mutateAsync({ subdomain, ...data });
            return { newPassword: res.newPassword, adminEmail: res.adminEmail };
          }}
        />
      ) : null}

      {targetCreateWorkspace ? (
        <PlatformWorkspaceCreateAdminDialog
          open={createAdminOpen}
          onOpenChange={setCreateAdminOpen}
          workspace={targetCreateWorkspace}
          createPending={createAdminMutation.isPending}
          onConfirm={async (subdomain, data) => {
            const res = await createAdminMutation.mutateAsync({ subdomain, ...data });
            return {
              initialPassword: res.initialPassword,
              adminEmail: res.adminEmail,
              name: res.name,
            };
          }}
        />
      ) : null}

      {targetRenameWorkspace ? (
        <PlatformWorkspaceRenameDialog
          open={renameOpen}
          onOpenChange={setRenameOpen}
          workspace={targetRenameWorkspace}
          renamePending={renameWorkspaceMutation.isPending}
          onConfirm={async (subdomain, madrasaName) => {
            await renameWorkspaceMutation.mutateAsync({ subdomain, madrasaName });
          }}
        />
      ) : null}

      <DetailDrawerShell
        open={Boolean(inspect)}
        onClose={modalState.handleCloseInspect}
        title={inspect?.madrasaName ?? "Workspace"}
      >
        {inspect ? (
          <EntityDescriptorSections
            entity={inspect}
            entityType="platformWorkspaces"
            descriptor={descriptor}
          />
        ) : null}
      </DetailDrawerShell>
    </>
  );
}
