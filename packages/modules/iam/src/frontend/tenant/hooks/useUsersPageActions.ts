import type { SystemUser } from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { Button } from "@mms/ui";
import { useUsersMutations } from "./useUsersApi";

interface UseUsersPageActionsParams {
  actorId?: string;
  t: TranslationFunction;
  /** Reloads the Work directory (used to recover from a stale-write conflict). */
  onReloadRequest?: () => void;
}

import { createElement } from "react";

/**
 * How long the Undo affordance stays available.
 *
 * The delete confirmation promises the record is restorable from the trash, so a
 * mis-click noticed while reading the list must still be undoable. Kept local so
 * the hook does not depend on the notify module's exported durations.
 */
const UNDO_WINDOW_MS = 16_000;

/** A unique-constraint collision: the login email / contact is already taken. */
function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error === "object" && error !== null) {
    const record = error as { code?: unknown; type?: unknown };
    if (record.code === "23505" || record.type === "duplicate_user_email") return true;
  }
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes("23505") ||
    message.includes("already exists") ||
    message.includes("duplicate key")
  );
}

/**
 * A 409 that is NOT a unique-constraint collision is a stale-write conflict.
 *
 * Every 409 used to be reported as "an active user already uses that login email
 * or contact", which invented a data collision for what was really a version clash.
 */
function isStaleWriteConflict(error: unknown): boolean {
  if (isUniqueConstraintError(error)) return false;
  if (typeof error === "object" && error !== null) {
    const record = error as { status?: unknown; type?: unknown };
    if (record.status === 409 || record.type === "conflict") return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return message.toLowerCase().includes("modified by another user");
}

export function useUsersPageActions({
  actorId: _actorId,
  t,
  onReloadRequest,
}: UseUsersPageActionsParams) {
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
    if (isUniqueConstraintError(error)) {
      notify.error(t("users.trash.restoreConflictTitle"), {
        description: t("users.trash.restoreConflictDesc"),
      });
      return;
    }
    if (isStaleWriteConflict(error)) {
      // Not a data collision: the row moved under us. Offer the recovery step.
      notify.warning(t("users.staleWriteTitle"), {
        description: t("users.staleWriteDesc", {
          action: t("users.staleWriteReload"),
        }),
        action: onReloadRequest
          ? createElement(
              Button,
              { variant: "outline", size: "sm", type: "button", onClick: onReloadRequest },
              t("users.staleWriteReload"),
            )
          : undefined,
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
        // The delete confirmation promises the record is restorable from the trash.
        // 8 s made that promise unreachable in practice for a mis-click discovered
        // while reading the list; keep the undo affordance available longer.
        { undoLabel: t("common.undo"), duration: UNDO_WINDOW_MS },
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
      // Same recovery affordance as a single delete: a bulk archive is one mis-click away.
      notify.archivedWithUndo(
        t("users.trash.deleted"),
        async () => {
          try {
            await bulkRestoreUsers.mutateAsync(ids);
            notify.success(t("users.trash.restored"));
          } catch (restoreError: unknown) {
            notifyRestoreError(restoreError);
          }
        },
        { undoLabel: t("common.undo"), duration: UNDO_WINDOW_MS },
      );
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
