import React from "react";
import type { PlatformUserProfile } from "@mms/contracts";
import { formatDate } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { useReducedMotion } from "@mms/ui/app/useReducedMotion";
import { BiDiText } from "@mms/ui/app/BiDiText";
import { ModuleDirectoryCards } from "@mms/fe-core/components/ModuleDirectoryCards";
import { DirectoryEntityCard } from "@mms/fe-core/components/DirectoryEntityCard";
import { DirectoryCardMetadata } from "@mms/fe-core/components/DirectoryCardMetadata";
import {
  PlatformAdminStatusBadges,
  PlatformAdminPermissionsBadges,
} from "@/platform/features/users/components/admin/PlatformAdminBadges";
import { PlatformAdminActionButtons } from "@/platform/features/users/components/admin/PlatformAdminActionButtons";
import { Checkbox } from "@mms/ui";
import type { EntityDescriptor } from "@mms/fe-core/components/entityRegistryTypes";

export interface PlatformAdminsListCardsProps {
  admins: PlatformUserProfile[];
  descriptor: EntityDescriptor<PlatformUserProfile>;
  onInspect: (admin: PlatformUserProfile) => void;
  onEditAccess: (admin: PlatformUserProfile) => void;
  onToggleStatus: (admin: PlatformUserProfile, mode: "disable" | "enable") => void;
  onDelete: (admin: PlatformUserProfile) => void;
  verifyPending?: boolean;
  onVerifyEmail?: (adminId: string) => void;
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (id: string) => void;
}

/**
 * Directory cards view for Platform Administrators, aligning with MMS [Entity]ListCards conventions.
 */
export function PlatformAdminsListCards({
  admins,
  descriptor,
  onInspect,
  onEditAccess,
  onToggleStatus,
  onDelete,
  verifyPending = false,
  onVerifyEmail,
  selectedIds,
  onToggleSelect,
}: PlatformAdminsListCardsProps): React.JSX.Element {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();

  return (
    <ModuleDirectoryCards>
      {admins.map((admin) => (
        <DirectoryEntityCard
          key={admin.id}
          entity={admin}
          reducedMotion={reducedMotion}
          accentClassName={
            admin.role === "super_user"
              ? "bg-primary/80 group-hover:bg-primary"
              : "bg-primary/50 group-hover:bg-primary"
          }
          className="flex flex-col justify-between cursor-pointer"
          onView={onInspect}
          headerSlot={
            <div className="flex min-w-0 items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {onToggleSelect && selectedIds && (
                  <Checkbox
                    checked={selectedIds.has(admin.id)}
                    onCheckedChange={() => onToggleSelect(admin.id)}
                    aria-label={admin.name}
                    className="shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  />
                )}
                <BiDiText
                  as="p"
                  className="min-w-0 truncate text-sm font-bold text-foreground"
                  titleFromContent
                >
                  {admin.name}
                </BiDiText>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                <PlatformAdminStatusBadges admin={admin} />
              </div>
            </div>
          }
          metadataSlot={
            <DirectoryCardMetadata
              descriptor={descriptor}
              entity={admin}
              visibleColumnIds={["email"]}
            />
          }
          footer={
            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/40 mt-3 w-full"
              onClick={(e) => e.stopPropagation()}
            >
              {admin.createdAt ? (
                <p className="text-xs text-muted-foreground font-semibold">
                  {t("platform.profileMemberSince")}: {formatDate(admin.createdAt)}
                </p>
              ) : (
                <span />
              )}
              <PlatformAdminActionButtons
                variant="card"
                admin={admin}
                onEditAccess={onEditAccess}
                onToggleStatus={onToggleStatus}
                onDelete={onDelete}
                verifyPending={verifyPending}
                onVerifyEmail={onVerifyEmail}
              />
            </div>
          }
        >
          <PlatformAdminPermissionsBadges admin={admin} />
        </DirectoryEntityCard>
      ))}
    </ModuleDirectoryCards>
  );
}
