import React from "react";
import type { Dispatch, SetStateAction } from "react";
import type { OnboardingData } from "@/platform/features/onboarding/components/OnboardingWizard";
import { useTranslation } from "@mms/fe-core/i18n";
import { Mail, UserCheck } from "lucide-react";
import {
  DEFAULT_GLOBAL_SETTINGS,
  getPasswordPolicyHintKey,
  type PlatformContactDto,
} from "@mms/contracts";
import { Alert, Badge, CompactSegmentedControl, Field, FormSelect } from "@mms/ui";
import { AuthEmailField, AuthPasswordField } from "@/components/entry";
import { PasswordStrengthMeter } from "@mms/fe-core/components/PasswordStrengthMeter";
import {
  PlatformContactPicker,
  splitContactName,
} from "@/platform/features/contacts/components/PlatformContactPicker";

/** The subset of onboarding data used by this step. */
export interface AdminSetupData {
  platformContactId?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  adminPhone?: string;
  password?: string;
  adminGender?: string;
  adminPasswordMode?: string;
}

interface AdminSetupProps {
  data: OnboardingData;
  onChange: Dispatch<SetStateAction<OnboardingData>>;
}

const PASSWORD_MODES = [
  { value: "email" as const, labelKey: "onboarding.admin.passwordModeEmail" as const },
  { value: "temporary" as const, labelKey: "onboarding.admin.passwordModeTemporary" as const },
];

/**
 * AdminSetup step component for onboarding.
 *
 * Platform Contacts is the single source of truth for the madrasa super admin:
 * the operator picks (or quick-creates) a contact from `PlatformContactPicker`,
 * reviews the read-only summary card (completing email/gender only if missing
 * on the contact), and selects the credential delivery mode.
 */
export default function AdminSetup({ data, onChange }: AdminSetupProps) {
  const { t } = useTranslation();
  const passwordMode = data.adminPasswordMode;
  const passwordHint = t(getPasswordPolicyHintKey(DEFAULT_GLOBAL_SETTINGS.passwordPolicy));

  const update = (field: keyof OnboardingData, fieldValue: unknown) => {
    onChange((prev) => ({ ...prev, [field]: fieldValue }) as OnboardingData);
  };

  const handleSelectContact = (contact: PlatformContactDto | null): void => {
    if (!contact) {
      onChange((prev) => ({
        ...prev,
        platformContactId: undefined,
        firstName: "",
        lastName: "",
        email: "",
        adminPhone: "",
        adminGender: "",
      }));
      return;
    }
    const { firstName, lastName } = splitContactName(contact.name);
    onChange((prev) => ({
      ...prev,
      platformContactId: contact.id,
      firstName,
      lastName,
      email: contact.email ?? "",
      adminPhone: contact.phone ?? "",
      adminGender: contact.gender ?? "",
    }));
  };

  const hasSelectedContact = Boolean(data.platformContactId);
  const fullName = [data.firstName, data.lastName].filter(Boolean).join(" ").trim();
  const missingEmail = hasSelectedContact && !data.email?.trim();
  const missingGender = hasSelectedContact && !data.adminGender;

  return (
    <div className="space-y-4">
      <PlatformContactPicker
        id="onboarding-admin-contact"
        value={data.platformContactId ?? ""}
        onSelect={handleSelectContact}
      />

      {hasSelectedContact ? (
        <div
          data-testid="selected-admin-contact-summary"
          className="space-y-3 rounded-lg border border-border bg-card p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <UserCheck className="h-4 w-4 text-primary" aria-hidden />
              <span>{fullName || "—"}</span>
            </div>
            {data.adminGender ? (
              <Badge tone="muted" size="sm">
                {data.adminGender === "female"
                  ? t("contacts.gender.female")
                  : t("contacts.gender.male")}
              </Badge>
            ) : null}
          </div>

          <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t("onboarding.admin.email")}</dt>
              <dd className="font-medium text-foreground">{data.email?.trim() || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("onboarding.admin.phone")}</dt>
              <dd className="font-medium text-foreground">{data.adminPhone?.trim() || "—"}</dd>
            </div>
          </dl>

          {missingEmail ? (
            <AuthEmailField
              id="email"
              label={t("onboarding.admin.email")}
              value={data.email || ""}
              placeholder={t("onboarding.admin.emailPlaceholder")}
              onChange={(value) => update("email", value)}
            />
          ) : null}

          {missingGender ? (
            <Field id="gender" label={t("onboarding.admin.gender")} required>
              <FormSelect
                id="gender"
                name="gender"
                required
                value={data.adminGender || ""}
                onChange={(value) => update("adminGender", value)}
                options={[
                  { value: "male", label: t("contacts.gender.male") },
                  { value: "female", label: t("contacts.gender.female") },
                ]}
                placeholder={t("onboarding.admin.gender")}
                className="h-11"
              />
            </Field>
          ) : null}
        </div>
      ) : null}

      <Field
        id="admin-password-mode"
        label={t("onboarding.admin.passwordModeLabel")}
        required
        hint={t(
          passwordMode === "temporary"
            ? "onboarding.admin.passwordModeTemporaryDesc"
            : "onboarding.admin.passwordModeEmailDesc",
        )}
      >
        <CompactSegmentedControl
          options={PASSWORD_MODES.map((mode) => ({ value: mode.value, label: t(mode.labelKey) }))}
          value={passwordMode}
          onChange={(value) => update("adminPasswordMode", value)}
          tone="card"
          layout="chips"
          fill
          ariaLabel={t("onboarding.admin.passwordModeLabel")}
        />
      </Field>

      {passwordMode === "temporary" ? (
        <div className="space-y-3">
          <AuthPasswordField
            id="admin-password"
            name="password"
            label={t("users.addTempPassword")}
            value={data.password || ""}
            onChange={(value) => update("password", value)}
            autoComplete="new-password"
            enterKeyHint="next"
            placeholder={passwordHint}
            describedBy="admin-password-policy"
          />
          <p id="admin-password-policy" className="text-xs text-muted-foreground">
            {passwordHint}
          </p>
          <PasswordStrengthMeter password={data.password || ""} showChecks />
          <AuthPasswordField
            id="admin-password-confirm"
            name="passwordConfirm"
            label={t("onboarding.admin.confirmPassword")}
            value={data.passwordConfirm || ""}
            onChange={(value) => update("passwordConfirm", value)}
            autoComplete="new-password"
            enterKeyHint="done"
          />
        </div>
      ) : (
        <Alert icon={Mail} tone="info" description={t("onboarding.admin.passwordEmailNotice")} />
      )}
    </div>
  );
}
