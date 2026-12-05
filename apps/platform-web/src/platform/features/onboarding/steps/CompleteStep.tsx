/**
 * @file CompleteStep.tsx
 * @description Onboarding step 4 — grouped review summary with 1-click edit jump-back and operator step-up.
 */

import React, { type ReactNode } from "react";
import { ClipboardCheck, Pencil } from "lucide-react";
import { SYSTEM_MODULES } from "@mms/contracts";
import { Button, Field, SectionCard } from "@mms/ui";
import { PasswordInput } from "@mms/fe-core/components/PasswordInput";
import { useTranslation } from "@mms/fe-core/i18n";
import { getAppDomain } from "@/lib/config/tenantConfig";
import type { OnboardingStepProps } from "@/platform/features/onboarding/onboardingWizardTypes";

export default function CompleteStep({
  data,
  onChange,
  onEditStep,
}: OnboardingStepProps): React.JSX.Element {
  const { t } = useTranslation();
  const appDomain = getAppDomain();
  const moduleCount = data.modules.filter((id) =>
    SYSTEM_MODULES.some((module) => module.id === id),
  ).length;

  return (
    <SectionCard
      title={t("onboarding.completeTitle")}
      subtitle={t("onboarding.completeSubtitle")}
      icon={ClipboardCheck}
    >
      <div className="space-y-4">
        <ReviewGroup
          title={t("onboarding.stepOrgLabel")}
          editLabel={t("common.edit")}
          onEdit={onEditStep ? () => onEditStep(1) : undefined}
        >
          <SummaryRow label={t("branding.madrasaName")} value={data.name} />
          <SummaryRow
            label={t("onboarding.madrasa.subdomainLabel")}
            value={data.subdomain ? `${data.subdomain}.${appDomain}` : "—"}
          />
          <SummaryRow
            label={t("organization.industryProfile")}
            value={t(`organization.industry.${data.industryType}` as never)}
          />
        </ReviewGroup>

        <ReviewGroup
          title={t("onboarding.stepModulesLabel")}
          editLabel={t("common.edit")}
          onEdit={onEditStep ? () => onEditStep(2) : undefined}
        >
          <SummaryRow
            label={t("platform.modulesTitle")}
            value={t("onboarding.completeModuleCount", { count: moduleCount })}
          />
        </ReviewGroup>

        <ReviewGroup
          title={t("onboarding.stepAdminLabel")}
          editLabel={t("common.edit")}
          onEdit={onEditStep ? () => onEditStep(3) : undefined}
        >
          <SummaryRow
            label={t("onboarding.stepAdminLabel")}
            value={`${data.firstName} ${data.lastName}`.trim() || "—"}
          />
          <SummaryRow label={t("onboarding.admin.email")} value={data.email || "—"} />
          {data.adminPhone?.trim() ? (
            <SummaryRow label={t("onboarding.admin.phone")} value={data.adminPhone.trim()} />
          ) : null}
          <SummaryRow
            label={t("onboarding.admin.gender")}
            value={data.adminGender ? t(`contacts.gender.${data.adminGender}` as never) : "—"}
          />
          <SummaryRow
            label={t("onboarding.admin.passwordModeLabel")}
            value={t(
              data.adminPasswordMode === "temporary"
                ? "onboarding.admin.passwordModeTemporary"
                : "onboarding.admin.passwordModeEmail",
            )}
          />
        </ReviewGroup>

        <div className="border-t border-border/50 pt-4">
          <Field
            id="onboarding-platform-password"
            label={t("platform.confirmPlatformPassword")}
            required
          >
            <PasswordInput
              id="onboarding-platform-password"
              name="platformPassword"
              autoComplete="current-password"
              placeholder={t("platform.confirmPlatformPasswordHint")}
              value={data.currentPassword}
              onChange={(e) => onChange((prev) => ({ ...prev, currentPassword: e.target.value }))}
              className="h-11 text-sm"
            />
          </Field>
        </div>
      </div>
    </SectionCard>
  );
}

function ReviewGroup({
  title,
  editLabel,
  onEdit,
  children,
}: {
  title: string;
  editLabel: string;
  onEdit?: () => void;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        {onEdit ? (
          <Button type="button" variant="ghost" size="sm" icon={Pencil} onClick={onEdit}>
            {editLabel}
          </Button>
        ) : null}
      </div>
      <dl className="space-y-2 text-sm">{children}</dl>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/50 pb-1.5 last:border-b-0 last:pb-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-foreground font-medium text-end">{value}</dd>
    </div>
  );
}
