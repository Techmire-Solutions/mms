import type { SystemUser } from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { useUsersMutations } from "./useUsersApi";

interface UseUsersPageActionsParams {
  actorId?: string;
  t: TranslationFunction;
}

function isRestoreConflictError(error: unknown): boolean {
  if (typeof error === "object" && error !== null) {
    const record = error as { status?: unknown; code?: unknown };
    if (record.status === 409 || record.code === "23505") return true;
  }
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes("23505") || message.includes("conflict") || message.includes("already exists")
  );
}

export function useUsersPageActions({ actorId: _actorId, t }: UseUsersPageActionsParams) {
  const {
    createUser,
    updateUser,
    inviteUser,
    deleteUser,
    restoreUser,
    bulkDeleteUsers,
    bulkRestoreUsers,
    resetPassword,
  } = useUsersMutations();

  const notifyRestoreError = (error: unknown): void => {
    if (isRestoreConflictError(error)) {
      notify.error(t("users.trash.restoreConflictTitle"), {
        description: t("users.trash.restoreConflictDesc"),
      });
      return;
    }
    notify.error(t("users.trash.actionFailed"), {
      description: error instanceof Error ? error.message : String(error),
    });
  };

  const handleDeleteUser = async (id: string): Promise<boolean> => {
    try {
      await deleteUser.mutateAsync(id);
      notify.archivedWithUndo(
        t("users.trash.deleted"),
        async () => {
          try {
            await restoreUser.mutateAsync(id);
            notify.success(t("users.trash.restored"));
          } catch (restoreError: unknown) {
            notifyRestoreError(restoreError);
          }
        },
        { undoLabel: t("common.undo"), duration: 8000 },
      );
      return true;
    } catch (error: unknown) {
      notify.error(t("users.trash.actionFailed"), {
        description: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  };

  const handleRestoreUser = async (id: string): Promise<boolean> => {
    try {
      await restoreUser.mutateAsync(id);
      notify.success(t("users.trash.restored"));
      return true;
    } catch (error: unknown) {
      notifyRestoreError(error);
      return false;
    }
  };

  const handleBulkDelete = async (ids: string[]): Promise<boolean> => {
    try {
      const result = await bulkDeleteUsers.mutateAsync(ids);
      if (result.failed > 0) {
        notify.warning(
          t("users.trash.bulkPartial", {
            succeeded: result.succeeded,
            failed: result.failed,
          }),
        );
        return false;
      }
      notify.success(t("users.trash.deleted"));
      return true;
    } catch (error: unknown) {
      notify.error(t("users.trash.actionFailed"), {
        description: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  };

  const handleBulkRestore = async (ids: string[]): Promise<boolean> => {
    try {
      const result = await bulkRestoreUsers.mutateAsync(ids);
      if (result.failed > 0) {
        notify.warning(
          t("users.trash.bulkPartial", {
            succeeded: result.succeeded,
            failed: result.failed,
          }),
        );
        return false;
      }
      notify.success(t("users.trash.restored"));
      return true;
    } catch (error: unknown) {
      notifyRestoreError(error);
      return false;
    }
  };

  const handleResetPassword = async (
    user: SystemUser,
    temporaryPassword: string,
  ): Promise<void> => {
    await resetPassword.mutateAsync({ userId: user.id, temporaryPassword });
    notify.success(t("users.resetPasswordToast"), {
      description: t("users.resetPasswordToastDesc", { name: user.name }),
    });
  };

  const handleSaveEdit = async (updated: SystemUser): Promise<void> => {
    await updateUser.mutateAsync({ id: updated.id, data: Object.assign({}, updated) });
    notify.success(t("users.saveChanges"));
  };

  const notifyUserCreated = (result: {
    inviteEmailSent?: boolean;
    inviteEmailError?: string;
  }): void => {
    if (result?.inviteEmailSent === false) {
      notify.warning(t("users.inviteEmailFailedTitle"), {
        description: result.inviteEmailError || t("users.inviteEmailFailedDesc"),
      });
      return;
    }
    notify.success(t("users.addSuccessTitle"));
  };

  const handleInvite = async (user: SystemUser): Promise<void> => {
    const result = await inviteUser.mutateAsync(Object.assign({}, user));
    notifyUserCreated(result);
  };

  const handleAddUser = async (user: SystemUser): Promise<void> => {
    const result = await createUser.mutateAsync(Object.assign({}, user));
    notifyUserCreated(result);
  };

  return {
    handleDeleteUser,
    handleRestoreUser,
    handleBulkDelete,
    handleBulkRestore,
    handleResetPassword,
    handleSaveEdit,
    handleInvite,
    handleAddUser,
  };
}
