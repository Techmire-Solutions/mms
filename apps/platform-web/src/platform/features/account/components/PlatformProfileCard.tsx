import React from "react";
import { Mail, User as UserIcon, CheckCircle2 } from "lucide-react";
import { formatDate } from "@mms/contracts";
import { SectionCard } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";

export interface PlatformUserProfileInfo {
  email: string;
  createdAt?: string;
  emailVerifiedAt?: string | null;
}

export function PlatformProfileCard({
  profile,
}: {
  profile: PlatformUserProfileInfo;
}): React.JSX.Element {
  const { t } = useTranslation();
  const memberSince = profile.createdAt ? formatDate(profile.createdAt) : null;

  return (
    <SectionCard accentColor="primary" className="text-start">
      <div className="space-y-4">
        <div className="flex items-start gap-3 text-sm">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <span className="block text-muted-foreground">{t("platform.profileEmail")}</span>
            <span
              className="mt-0.5 block break-all font-semibold text-foreground"
              title={profile.email}
            >
              {profile.email}
            </span>
          </div>
        </div>
        {memberSince ? (
          <div className="flex items-center gap-3 text-sm">
            <UserIcon className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
            <span className="text-muted-foreground">{t("platform.profileMemberSince")}</span>
            <span className="font-semibold text-foreground ms-auto">{memberSince}</span>
          </div>
        ) : null}
        {profile.emailVerifiedAt ? (
          <div className="flex items-center gap-2 text-sm text-primary font-bold pt-2 border-t border-border/40">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden />
            <span>{t("platform.profileEmailVerified")}</span>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
