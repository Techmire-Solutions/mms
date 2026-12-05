import React from "react";
import type { Dispatch, SetStateAction } from "react";
import type { OnboardingData } from "@/platform/features/onboarding/components/OnboardingWizard";
import { useTranslation } from "@mms/fe-core/i18n";
import { Mail } from "lucide-react";
import {
  DEFAULT_GLOBAL_SETTINGS,
  getPasswordPolicyHintKey,
  type PlatformContactDto,
} from "@mms/contracts";
import { Alert, CompactSegmentedControl, Field, FormSelect } from "@mms/ui";
import { AuthEmailField, AuthPasswordField } from "@/components/entry";
import { PasswordStrengthMeter } from "@mms/fe-core/components/PasswordStrengthMeter";
import {
  PlatformContactPicker,
  splitContactName,
} from "@/platform/features/contacts/components/PlatformContactPicker";
import { PlatformContactSummaryCard } from "@/platform/features/contacts/components/PlatformContactSummaryCard";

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
        required
        onSelect={handleSelectContact}
      />

      {hasSelectedContact ? (
        <PlatformContactSummaryCard
          name={fullName}
          email={data.email}
          phone={data.adminPhone}
          gender={data.adminGender}
        >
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
        </PlatformContactSummaryCard>
      ) : null}

      <div className="space-y-4 border-t border-border/50 pt-4">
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
    </div>
  );
}
