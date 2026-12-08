import type React from "react";
import { ShieldCheck, User } from "lucide-react";
import {
  getPrimaryEmail,
  getPrimaryPhone,
  normalizePhoneInput,
  type TenantUserProfile,
} from "@mms/contracts";
import { FormSubmitActions } from "@mms/ui";
import { Card, CardContent } from "@mms/ui";
import { CardTitleBar } from "@mms/ui";
import { Input } from "@mms/ui";
import { Field } from "@mms/ui/app/FormField";
import { Alert } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { CARD_STRIPE_INSET } from "@mms/fe-core/ui/semanticTone";
import { cn } from "@mms/ui";

export interface AccountProfileContactTabProps {
  profile: TenantUserProfile;
  name: string;
  phone: string;
  contactEmail: string;
  contactErrors?: Record<string, string>;
  savingContact: boolean;
  onNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onContactEmailChange: (value: string) => void;
  onSaveContact: () => Promise<void>;
}

export function AccountProfileContactTab({
  profile,
  name,
  phone,
  contactEmail,
  contactErrors = {},
  savingContact,
  onNameChange,
  onPhoneChange,
  onContactEmailChange,
  onSaveContact,
}: AccountProfileContactTabProps): React.JSX.Element {
  const { t } = useTranslation();

  const originalName = profile.contact?.name ?? "";
  const originalPhone = profile.contact ? (getPrimaryPhone(profile.contact) ?? "") : "";
  const originalEmail = profile.contact ? (getPrimaryEmail(profile.contact) ?? "") : "";
  const contactDirty =
    name !== originalName || phone !== originalPhone || contactEmail !== originalEmail;

  return (
    // Title bar and content each reserve the stripe inset; `ps-0` stops Card stacking a second one.
    <Card accentColor="primary" className="group/profile-card ps-0">
      <CardTitleBar
        inset
        icon={<User className="h-4 w-4 text-primary" />}
        title={t("account.contactSection")}
        subtitle={t("account.contactSectionDesc")}
      />
      <CardContent className={cn("pt-5 space-y-4", CARD_STRIPE_INSET)}>
        {!profile.contact ? (
          <Alert
            icon={ShieldCheck}
            title={t("account.unlinkedTitle")}
            description={t("account.noContact")}
            className="items-start"
          />
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void onSaveContact();
            }}
            className="space-y-4"
          >
            <Field
              id="profile-name"
              label={t("account.fieldName")}
              error={contactErrors.name || undefined}
              required
            >
              <Input
                id="profile-name"
                name="profileName"
                aria-invalid={Boolean(contactErrors.name)}
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
                required
                autoComplete="name"
                className="min-h-11"
              />
            </Field>
            <Field
              id="profile-phone"
              label={t("account.fieldPhone")}
              error={contactErrors.phone || contactErrors.phones || undefined}
              required
            >
              <Input
                id="profile-phone"
                name="profilePhone"
                type="tel"
                aria-invalid={Boolean(contactErrors.phone || contactErrors.phones)}
                value={phone}
                onChange={(event) => onPhoneChange(event.target.value)}
                onBlur={() => onPhoneChange(normalizePhoneInput(phone))}
                required
                autoComplete="tel"
                className="min-h-11"
              />
            </Field>
            <Field
              id="profile-contact-email"
              label={t("account.contactEmail")}
              hint={t("account.contactEmailHint")}
              error={contactErrors.emails || contactErrors.email || undefined}
              required
            >
              <Input
                id="profile-contact-email"
                name="profileContactEmail"
                type="email"
                aria-invalid={Boolean(contactErrors.emails || contactErrors.email)}
                value={contactEmail}
                onChange={(event) => onContactEmailChange(event.target.value)}
                required
                autoComplete="email"
                className="min-h-11"
              />
            </Field>
            <FormSubmitActions
              submitLabel={t("account.saveContact")}
              pending={savingContact}
              disabled={!contactDirty}
            />
          </form>
        )}
      </CardContent>
    </Card>
  );
}
