import React from "react";
import { Ban, CheckCircle2, MailCheck, ShieldCheck, Trash2 } from "lucide-react";
import { RowActionsMenu, type RowActionItem } from "@mms/ui/app/RowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";
import type { PlatformUserProfile } from "@mms/contracts";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";

export interface PlatformAdminActionButtonsProps {
  admin: PlatformUserProfile;
  onEditAccess: (admin: PlatformUserProfile) => void;
  onToggleStatus: (admin: PlatformUserProfile, mode: "disable" | "enable") => void;
  onDelete: (admin: PlatformUserProfile) => void;
  verifyPending?: boolean;
  onVerifyEmail?: (adminId: string) => void;
  /** Optional controlled open state (tests/programmatic menus). */
  open?: boolean;
  /** Trigger chrome context. Default `table`. */
  variant?: "table" | "card";
}

/**
 * Platform operator row/card actions — one shared 3-dot menu. Non-admin rows have no
 * management surface (super-admin protection) and render nothing.
 */
export function PlatformAdminActionButtons({
  admin,
  onEditAccess,
  onToggleStatus,
  onDelete,
  verifyPending = false,
  onVerifyEmail,
  open,
  variant = "table",
}: PlatformAdminActionButtonsProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const { isSuperUser } = usePlatformPermissions();

  if (admin.role !== "admin") {
    return null;
  }

  const isDisabled = Boolean(admin.disabledAt);
  const items: RowActionItem[] = [];

  if (!admin.emailVerifiedAt && onVerifyEmail) {
    items.push({
      id: "verify-email",
      label: t("users.actionVerifyEmail"),
      icon: MailCheck,
      disabled: verifyPending,
      onSelect: () => onVerifyEmail(admin.id),
    });
  }

  if (isSuperUser) {
    items.push(
      {
        id: "edit-access",
        label: t("platform.editAdminAccess"),
        icon: ShieldCheck,
        onSelect: () => onEditAccess(admin),
      },
      {
        id: "toggle-status",
        label: t(isDisabled ? "platform.enableAdmin" : "platform.disableAdmin"),
        icon: isDisabled ? CheckCircle2 : Ban,
        onSelect: () => onToggleStatus(admin, isDisabled ? "enable" : "disable"),
      },
      {
        id: "delete",
        label: t("platform.deleteAdmin"),
        icon: Trash2,
        tone: "destructive",
        onSelect: () => onDelete(admin),
      },
    );
  }

  return (
    <RowActionsMenu
      open={open}
      triggerLabel={t("common.actionsFor", { name: admin.name })}
      triggerVariant={variant}
      items={items}
    />
  );
}
