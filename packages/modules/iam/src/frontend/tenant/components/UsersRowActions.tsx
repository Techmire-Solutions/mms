import type { JSX } from "react";
import { Eye, KeyRound, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { canManageTargetUser, isPlatformManagedRole, type SystemUser } from "@mms/contracts";
import { RowActionsMenu, type RowActionItem } from "@mms/ui/app/RowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";
import { useOptionalAuth } from "@mms/fe-core/auth/AuthContext";

interface UsersRowActionsProps {
  user: SystemUser;
  canWrite: boolean;
  canDelete: boolean;
  showDeleted: boolean;
  /** When true, omit View (card already exposes a View control). */
  hideViewItem?: boolean;
  /** Card footer trigger chrome; defaults to the table trigger. */
  triggerClassName?: string;
  onView: (user: SystemUser) => void;
  onEdit: (user: SystemUser) => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onResetPassword: (user: SystemUser) => void;
}

export function UsersRowActions({
  user,
  canWrite,
  canDelete,
  showDeleted,
  hideViewItem = false,
  triggerClassName,
  onView,
  onEdit,
  onDelete,
  onRestore,
  onResetPassword,
}: UsersRowActionsProps): JSX.Element {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  const authUser = auth?.user;

  const isSelf = authUser ? String(user.id) === String(authUser.id) : false;
  const canManageTarget = authUser ? canManageTargetUser(authUser.role, user.role) : true;
  // The apex super admin is created/managed by the platform console: the tenant
  // Users module never edits, deletes or resets it (profile edits live in Account).
  const isPlatformManaged = isPlatformManagedRole(user.role);
  const canMutateTarget = canWrite && canManageTarget && !isPlatformManaged;
  const canDeleteTarget = canDelete && !isSelf && canManageTarget && !isPlatformManaged;
  const canRestoreTarget = canDelete && canManageTarget && !isPlatformManaged;
  const canResetTarget = canMutateTarget && !isSelf;

  const items: RowActionItem[] = [];

  if (!hideViewItem) {
    items.push({
      id: "view",
      label: t("users.actionView", { name: user.name }),
      icon: Eye,
      onSelect: () => onView(user),
    });
  }
  if (canMutateTarget && !showDeleted) {
    items.push({
      id: "edit",
      label: t("users.actionEdit", { name: user.name }),
      icon: Pencil,
      onSelect: () => onEdit(user),
    });
  }
  if (canResetTarget && !showDeleted) {
    items.push({
      id: "reset-password",
      label: t("users.actionResetPassword", { name: user.name }),
      icon: KeyRound,
      onSelect: () => onResetPassword(user),
    });
  }
  if (showDeleted && canRestoreTarget) {
    items.push({
      id: "restore",
      label: t("users.trash.restore"),
      icon: RotateCcw,
      onSelect: () => onRestore(user.id),
    });
  } else if (!showDeleted && canDeleteTarget) {
    items.push({
      id: "delete",
      label: t("users.trash.delete", { name: user.name }),
      icon: Trash2,
      tone: "destructive",
      onSelect: () => onDelete(user.id),
    });
  }

  return (
    <RowActionsMenu
      triggerLabel={t("common.actionsFor", { name: user.name })}
      triggerClassName={triggerClassName}
      items={items}
    />
  );
}
