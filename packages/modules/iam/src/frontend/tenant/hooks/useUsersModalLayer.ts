import { useState } from "react";
import { canManageTargetUser, isPlatformManagedRole, type SystemUser } from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { useMessageComposerState } from "../host/useMessageComposerState";
import { notify } from "@mms/fe-core/notify";
import { buildUsersModalLayerProps } from "./usersPageModalLayerProps";
import type { useUsersPageActions } from "./useUsersPageActions";

export interface UseUsersModalLayerOptions {
  authUser: { id?: string; role?: string } | null;
  canWrite: boolean;
  /**
   * Creating a user always assigns a role, and only admin/super_admin may assign
   * one (`filterAssignableRoles`). Without this a `users.manage` holder could open
   * the add/invite modals and never satisfy the role step.
   */
  canCreateUsers: boolean;
  canDelete: boolean;
  canMessageUsers?: boolean;
  users: SystemUser[];
  actions: ReturnType<typeof useUsersPageActions>;
  t: TranslationFunction;
  /** Reloads the directory after a stale-write conflict. */
  onReloadUser?: (id: string) => void;
}

export function useUsersModalLayer({
  authUser,
  canWrite,
  canCreateUsers,
  canDelete,
  canMessageUsers = false,
  users,
  actions,
  t,
  onReloadUser,
}: UseUsersModalLayerOptions) {
  const [viewing, setViewing] = useState<SystemUser | null>(null);
  const [editing, setEditing] = useState<SystemUser | null>(null);
  const [resettingPasswordFor, setResettingPasswordFor] = useState<SystemUser | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);

  const actorId = authUser?.id ?? "system";

  const handleOpenEdit = (user: SystemUser): void => {
    if (isPlatformManagedRole(user.role)) {
      notify.error(t("users.errorPlatformManagedRole"));
      return;
    }
    if (!canManageTargetUser(authUser?.role, user.role)) {
      notify.error(t("users.errors.cannotModifySuperAdmin"));
      return;
    }
    setEditing(user);
  };

  const handleOpenPasswordReset = (user: SystemUser): void => {
    if (user.id === actorId) {
      notify.info(t("users.resetPasswordSelfTitle"), {
        description: t("users.resetPasswordSelfDescription"),
      });
      return;
    }
    if (isPlatformManagedRole(user.role)) {
      notify.error(t("users.errorPlatformManagedRole"));
      return;
    }
    if (!canManageTargetUser(authUser?.role, user.role)) {
      notify.error(t("users.errors.cannotResetSuperAdminPassword"));
      return;
    }
    setResettingPasswordFor(user);
  };

  const { messagingTarget, openComposer, closeComposer } = useMessageComposerState();

  const handleMessageUsers = (channel: "sms" | "whatsapp" | "email", targetUsers: SystemUser[]) => {
    if (!canMessageUsers) return;
    openComposer(
      channel,
      targetUsers.map((u) => ({
        id: u.id,
        name: u.name,
        phone: u.phone || "",
        email: u.email || "",
      })),
    );
  };

  const handleOpenAddUser = () => {
    if (canCreateUsers) setShowAddUser(true);
  };
  const handleOpenInviteUser = () => {
    if (canCreateUsers) setShowInvite(true);
  };

  const liveViewing = viewing
    ? (users.find((candidate) => String(candidate.id) === String(viewing.id)) ?? viewing)
    : null;

  const modalLayerProps = buildUsersModalLayerProps({
    viewing: liveViewing,
    editing,
    resettingPasswordFor,
    showAddUser,
    showInvite,
    canWrite,
    canCreateUsers,
    canDelete,
    users,
    messagingTarget,
    actions,
    setViewing,
    setEditing,
    setResettingPasswordFor,
    setShowAddUser,
    setShowInvite,
    handleOpenEdit,
    closeComposer,
    onReloadUser,
  });

  return {
    viewing,
    setViewing,
    editing,
    setEditing,
    resettingPasswordFor,
    setResettingPasswordFor,
    showAddUser,
    setShowAddUser,
    showInvite,
    setShowInvite,
    handleOpenEdit,
    handleOpenPasswordReset,
    handleOpenAddUser,
    handleOpenInviteUser,
    handleMessageUsers,
    modalLayerProps,
  };
}
