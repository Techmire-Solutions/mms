import React from "react";
import { Shield, AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  type filterRbacModulesForSettings,
  type resolveWorkspaceRole,
  workspaceRoleDescription,
  type ModuleCustomField,
  type PermissionAction,
  type SystemUser,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useUsersConfig } from "../host/useUsersConfig";
import { UserRoleBadge } from "./UserBadges";
import { DetailSectionCard } from "@mms/fe-core/components/DetailSectionCard";
import { DetailAttributeRow } from "@mms/fe-core/components/DetailAttributeRow";
import { UserDetailBasicCard } from "./UserDetailBasicCard";
import { UserDetailPermissionsCard } from "./UserDetailPermissionsCard";

export interface UserDetailSectionsProps {
  user: SystemUser;
  canMutate: boolean;
  canMessage?: boolean;
  fmtDate: (ts: string) => string;
  workspaceRole: ReturnType<typeof resolveWorkspaceRole> | null;
  effectivePerms: Record<string, PermissionAction[]>;
  visibleModules: ReturnType<typeof filterRbacModulesForSettings>;
  onCompose: (channel: "sms" | "whatsapp" | "email") => void;
  onVerifyEmail: () => void;
  verifyEmailPending: boolean;
}

/** Basic / Role / Permissions / Security / Custom Fields cards inside the user detail drawer. */
export function UserDetailSections({
  user,
  canMutate,
  canMessage = canMutate,
  fmtDate,
  workspaceRole,
  effectivePerms,
  visibleModules,
  onCompose,
  onVerifyEmail,
  verifyEmailPending,
}: UserDetailSectionsProps): React.JSX.Element {
  const { t } = useTranslation();
  const config = useUsersConfig() as { customFields?: ModuleCustomField[] };
  const customFields = config.customFields ?? [];

  return (
    <div className="space-y-4">
      <UserDetailBasicCard
        user={user}
        canMutate={canMutate}
        canMessage={canMessage}
        fmtDate={fmtDate}
        onCompose={onCompose}
        onVerifyEmail={onVerifyEmail}
        verifyEmailPending={verifyEmailPending}
      />

      <DetailSectionCard
        title={t("users.detailRole")}
        accentColor="secondary"
        className="divide-y divide-border/50 p-0"
      >
        <DetailAttributeRow
          variant="inset"
          icon={Shield}
          label={t("users.detailRole")}
          value={
            workspaceRole ? (
              <div className="space-y-2">
                <UserRoleBadge roleId={workspaceRole.id} />
                <p className="text-xs text-muted-foreground font-normal">
                  {workspaceRoleDescription(workspaceRole, t)}
                </p>
              </div>
            ) : (
              <span className="text-muted-foreground font-normal">{t("users.detailNoRole")}</span>
            )
          }
        />
      </DetailSectionCard>

      <UserDetailPermissionsCard effectivePerms={effectivePerms} visibleModules={visibleModules} />

      <DetailSectionCard
        title={t("users.detailSecurity")}
        accentColor="destructive"
        className="divide-y divide-border/50 p-0"
      >
        <DetailAttributeRow
          variant="inset"
          icon={AlertTriangle}
          label={t("users.col2fa")}
          value={
            user.twoFactorEnabled ? (
              <span className="inline-flex items-center gap-1 text-primary">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("users.twoFactorOn")}
              </span>
            ) : (
              t("users.twoFactorOff")
            )
          }
        />
        <DetailAttributeRow
          variant="inset"
          icon={AlertTriangle}
          label={t("users.detailFailedLogins")}
          value={user.failedLoginAttempts}
        />
      </DetailSectionCard>

      {customFields.length > 0 ? (
        <DetailSectionCard
          title={t("customFields.title")}
          accentColor="info"
          className="divide-y divide-border/50 p-0"
        >
          {customFields.map((cf) => {
            const rawVal = user[cf.id];
            const displayVal =
              typeof rawVal === "boolean"
                ? rawVal
                  ? t("common.yes")
                  : t("common.no")
                : rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== ""
                  ? String(rawVal)
                  : "—";
            return (
              <DetailAttributeRow
                key={cf.id}
                variant="inset"
                icon={Shield}
                label={cf.label}
                value={displayVal}
              />
            );
          })}
        </DetailSectionCard>
      ) : null}
    </div>
  );
}
