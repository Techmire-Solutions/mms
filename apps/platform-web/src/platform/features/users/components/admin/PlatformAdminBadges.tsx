import { platformPermissionEntries } from "@/platform/features/users/lib/platformPermissionConfig";
import React from "react";
import { StatusBadge } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { SEMANTIC_BADGE } from "@/lib/ui/semanticTone";
import type { PlatformUserProfile } from "@mms/contracts";

export interface PlatformAdminStatusBadgesProps {
  admin: PlatformUserProfile;
}

export function PlatformAdminStatusBadges({
  admin,
}: PlatformAdminStatusBadgesProps): React.JSX.Element {
  const { t } = useTranslation();
  const isDisabled = Boolean(admin.disabledAt);

  return (
    <div className="flex flex-wrap gap-1.5">
      {isDisabled ? (
        <StatusBadge
          status="disabled"
          config={{
            disabled: {
              label: t("platform.adminDisabled"),
              cls: SEMANTIC_BADGE.destructive,
            },
          }}
          size="sm"
        />
      ) : null}
      <StatusBadge
        status={admin.role}
        config={{
          super_user: {
            label: t("platform.roleSuperUser"),
            cls: SEMANTIC_BADGE.primary,
          },
          admin: { label: t("platform.roleAdmin"), cls: SEMANTIC_BADGE.muted },
        }}
        size="sm"
      />
    </div>
  );
}

/** Role-only badge for the admins table's Role column. */
export function PlatformAdminRoleBadge({
  admin,
}: PlatformAdminStatusBadgesProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <StatusBadge
      status={admin.role}
      config={{
        super_user: {
          label: t("platform.roleSuperUser"),
          cls: SEMANTIC_BADGE.primary,
        },
        admin: { label: t("platform.roleAdmin"), cls: SEMANTIC_BADGE.muted },
      }}
      size="sm"
    />
  );
}

/** Account state only (Active / Disabled) for the admins table's Status column. */
export function PlatformAdminAccountStatusBadge({
  admin,
}: PlatformAdminStatusBadgesProps): React.JSX.Element {
  const { t } = useTranslation();
  const isDisabled = Boolean(admin.disabledAt);
  return (
    <StatusBadge
      status={isDisabled ? "disabled" : "active"}
      config={{
        active: {
          label: t("platform.adminActive"),
          cls: SEMANTIC_BADGE.success,
        },
        disabled: {
          label: t("platform.adminDisabled"),
          cls: SEMANTIC_BADGE.destructive,
        },
      }}
      size="sm"
    />
  );
}

export interface PlatformAdminPermissionsBadgesProps {
  admin: PlatformUserProfile;
}

export function PlatformAdminPermissionsBadges({
  admin,
}: PlatformAdminPermissionsBadgesProps): React.JSX.Element {
  const { t } = useTranslation();

  if (admin.role !== "admin") {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  const perms = admin.permissions;
  const activePerms = platformPermissionEntries().filter(([key]) => perms?.[key]);

  if (activePerms.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">{t("platform.adminNoCapabilities")}</span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {activePerms.map(([key, cap]) => (
        <StatusBadge
          key={key}
          status={key}
          config={{
            [key]: {
              label: t(cap.labelKey),
              cls: SEMANTIC_BADGE.primary,
            },
          }}
          size="sm"
        />
      ))}
    </div>
  );
}
