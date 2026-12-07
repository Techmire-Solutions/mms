import React from "react";
import { Blocks, ExternalLink, KeyRound, Pencil, Trash2, UserPlus } from "lucide-react";
import { Label, Switch } from "@mms/ui";
import {
  ROW_ACTIONS_CARD_TRIGGER_CLASS,
  RowActionsMenu,
  type RowActionItem,
} from "@mms/ui/app/RowActionsMenu";
import { useTranslation } from "@mms/fe-core/i18n";

interface WorkspaceRowActionsProps {
  subdomain: string;
  enabled: boolean;
  requireEmailVerification?: boolean;
  busy: boolean;
  deletePending: boolean;
  tenantLink: string;
  variant?: "table" | "card";
  onToggle: (enabled: boolean) => void;
  onToggleEmailVerification?: (requireEmailVerification: boolean) => void;
  onOpenModules: () => void;
  onOpenDelete?: () => void;
  onOpenResetPassword?: () => void;
  onOpenCreateAdmin?: () => void;
  onOpenRename?: () => void;
}

/**
 * Workspace row/card actions — one shared 3-dot menu. The table cell holds only the
 * menu trigger; the card footer keeps the enable / email-verification switches and
 * places the trigger after them.
 */
export function WorkspaceRowActions({
  subdomain,
  enabled,
  requireEmailVerification,
  busy,
  deletePending,
  tenantLink,
  variant = "card",
  onToggle,
  onToggleEmailVerification,
  onOpenModules,
  onOpenDelete,
  onOpenResetPassword,
  onOpenCreateAdmin,
  onOpenRename,
}: WorkspaceRowActionsProps): React.JSX.Element {
  const { t } = useTranslation();

  const items: RowActionItem[] = [
    {
      id: "open",
      label: t("platform.openWorkspace"),
      icon: ExternalLink,
      href: tenantLink,
    },
    {
      id: "modules",
      label: t("platform.modulesTitle"),
      icon: Blocks,
      disabled: busy,
      onSelect: onOpenModules,
    },
  ];

  if (onOpenCreateAdmin) {
    items.push({
      id: "create-admin",
      label: t("platform.tooltipCreateAdmin", { subdomain }),
      icon: UserPlus,
      disabled: busy,
      onSelect: onOpenCreateAdmin,
    });
  }

  if (onOpenResetPassword) {
    items.push({
      id: "reset-password",
      label: t("platform.tooltipResetPassword", { subdomain }),
      icon: KeyRound,
      disabled: busy,
      onSelect: onOpenResetPassword,
    });
  }

  if (onOpenRename) {
    items.push({
      id: "rename",
      label: t("platform.renameWorkspace"),
      icon: Pencil,
      disabled: busy,
      onSelect: onOpenRename,
    });
  }

  if (onOpenDelete) {
    items.push({
      id: "delete",
      label: t("platform.deleteWorkspace"),
      icon: Trash2,
      tone: "destructive",
      disabled: busy || deletePending,
      onSelect: onOpenDelete,
    });
  }

  const menu = (
    <RowActionsMenu
      triggerLabel={t("common.actionsFor", { name: subdomain })}
      triggerVariant={variant === "card" ? "card" : "table"}
      triggerClassName={variant === "card" ? ROW_ACTIONS_CARD_TRIGGER_CLASS : undefined}
      newTabLabel={t("common.opensInNewTab")}
      items={items}
    />
  );

  if (variant === "table") return menu;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/40">
      <div className="flex flex-wrap items-center gap-4 sm:gap-6 min-h-11">
        <div className="flex items-center gap-2.5">
          <Switch
            id={`toggle-${subdomain}`}
            checked={enabled}
            disabled={busy}
            onCheckedChange={onToggle}
            aria-label={t("platform.workspaceActive")}
            className="scale-100"
          />
          <Label
            htmlFor={`toggle-${subdomain}`}
            className="text-xs font-bold text-muted-foreground cursor-pointer select-none"
          >
            {enabled ? t("platform.workspaceActive") : t("platform.workspaceInactive")}
          </Label>
        </div>

        {onToggleEmailVerification && (
          <div className="flex items-center gap-2.5">
            <Switch
              id={`toggle-verify-${subdomain}`}
              checked={Boolean(requireEmailVerification)}
              disabled={busy}
              onCheckedChange={onToggleEmailVerification}
              aria-label={t("platform.emailVerification")}
              className="scale-100"
            />
            <Label
              htmlFor={`toggle-verify-${subdomain}`}
              className="text-xs font-bold text-muted-foreground cursor-pointer select-none"
            >
              {requireEmailVerification
                ? t("platform.emailVerificationRequired")
                : t("platform.emailVerificationOptional")}
            </Label>
          </div>
        )}
      </div>

      <div className="w-full sm:w-auto flex items-center justify-end">{menu}</div>
    </div>
  );
}
