import React, { type ReactNode } from "react";
import { UserCheck } from "lucide-react";
import { Badge } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";

export interface PlatformContactSummaryCardProps {
  name: string;
  email?: string | null;
  phone?: string | null;
  gender?: "male" | "female" | "" | null;
  testId?: string;
  /** Optional inline fields rendered inside the card when a required attribute is missing. */
  children?: ReactNode;
}

/**
 * Shared read-only summary card for a selected Platform Contact (DRY SSOT).
 * Reused by New Madrasa onboarding (`AdminSetup`) and Workspace Create Admin dialog.
 */
export function PlatformContactSummaryCard({
  name,
  email,
  phone,
  gender,
  testId = "selected-admin-contact-summary",
  children,
}: PlatformContactSummaryCardProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div data-testid={testId} className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
          <UserCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          <span className="truncate">{name.trim() || "—"}</span>
        </div>
        {gender ? (
          <Badge tone="muted" size="sm">
            {gender === "female" ? t("contacts.gender.female") : t("contacts.gender.male")}
          </Badge>
        ) : null}
      </div>

      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-muted-foreground">{t("onboarding.admin.email")}</dt>
          <dd className="truncate font-medium text-foreground">{email?.trim() || "—"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">{t("onboarding.admin.phone")}</dt>
          <dd className="truncate font-medium text-foreground">{phone?.trim() || "—"}</dd>
        </div>
      </dl>

      {children}
    </div>
  );
}
