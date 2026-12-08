import { PasswordStrengthMeter } from "@mms/fe-core/components/PasswordStrengthMeter";
import { FormSubmitActions } from "@mms/ui";
import { useId, useState } from "react";
import { Lock } from "lucide-react";
import { PasswordInput } from "@mms/fe-core/components/PasswordInput";
import { Button } from "@mms/ui";
import { Card, CardContent } from "@mms/ui";
import { CardTitleBar } from "@mms/ui";
import { Field, FieldErrorMessage } from "@mms/ui/app/FormField";
import { useTranslation } from "@mms/fe-core/i18n";
import { CARD_STRIPE_INSET } from "@mms/fe-core/ui/semanticTone";
import { cn } from "@mms/ui";

export interface AccountProfilePasswordCardProps {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  passwordBusy: boolean;
  passwordErrors?: Record<string, string>;
  showPasswordForm: boolean;
  onCurrentPasswordChange: (value: string) => void;
  onNewPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onShowPasswordForm: () => void;
  onCancelPasswordChange: () => void;
  onChangePassword: () => Promise<void>;
}

export function AccountProfilePasswordCard({
  currentPassword,
  newPassword,
  confirmPassword,
  passwordBusy,
  passwordErrors = {},
  showPasswordForm,
  onCurrentPasswordChange,
  onNewPasswordChange,
  onConfirmPasswordChange,
  onShowPasswordForm,
  onCancelPasswordChange,
  onChangePassword,
}: AccountProfilePasswordCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const [confirmTouched, setConfirmTouched] = useState(false);
  const mismatchError =
    passwordErrors.confirmPassword ||
    (confirmTouched && newPassword && confirmPassword && newPassword !== confirmPassword
      ? t("account.passwordMismatch")
      : newPassword && confirmPassword && newPassword !== confirmPassword
        ? t("account.passwordMismatch")
        : "");

  return (
    // Title bar and content each reserve the stripe inset; `ps-0` stops Card stacking a second one.
    <Card accentColor="success" className="group/password-card ps-0">
      <CardTitleBar
        inset
        icon={<Lock className="h-4 w-4 text-primary" />}
        title={t("account.changePassword")}
        subtitle={t("account.changePassword")}
      />
      <CardContent className={cn("pt-5 space-y-4", CARD_STRIPE_INSET)}>
        {!showPasswordForm ? (
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onShowPasswordForm}
              className="w-full min-h-11"
            >
              {t("account.changePassword")}
            </Button>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              setConfirmTouched(true);
              void onChangePassword();
            }}
            className="space-y-4"
          >
            <Field
              id={`${id}-current-password`}
              label={t("account.currentPassword")}
              error={passwordErrors.currentPassword || undefined}
              required
            >
              <PasswordInput
                id={`${id}-current-password`}
                name="currentPassword"
                aria-invalid={Boolean(passwordErrors.currentPassword)}
                value={currentPassword}
                onChange={(event) => onCurrentPasswordChange(event.target.value)}
                required
                autoComplete="current-password"
                className="min-h-11"
              />
            </Field>
            <div className="space-y-1">
              <Field
                id={`${id}-new-password`}
                label={t("account.newPassword")}
                hint={t("account.passwordRulesHint")}
                error={passwordErrors.newPassword || undefined}
                required
              >
                <PasswordInput
                  id={`${id}-new-password`}
                  name="newPassword"
                  aria-invalid={Boolean(passwordErrors.newPassword)}
                  value={newPassword}
                  onChange={(event) => onNewPasswordChange(event.target.value)}
                  required
                  autoComplete="new-password"
                  className="min-h-11"
                />
              </Field>
              <PasswordStrengthMeter password={newPassword} />
            </div>
            <div className="space-y-1">
              <PasswordInput
                id={`${id}-confirm-password`}
                name="confirmPassword"
                label={t("account.confirmPassword")}
                aria-invalid={Boolean(mismatchError)}
                aria-describedby={mismatchError ? `${id}-confirm-password-error` : undefined}
                value={confirmPassword}
                onChange={(event) => onConfirmPasswordChange(event.target.value)}
                onBlur={() => setConfirmTouched(true)}
                required
                autoComplete="new-password"
                className="min-h-11"
              />
              {newPassword && confirmPassword && newPassword === confirmPassword ? (
                <p className="text-xs mt-1 font-medium text-success">
                  {t("account.passwordSecure")}
                </p>
              ) : null}
              {mismatchError ? (
                <FieldErrorMessage id={`${id}-confirm-password-error`} message={mismatchError} />
              ) : null}
            </div>
            <FormSubmitActions
              submitLabel={t("account.changePassword")}
              pending={passwordBusy}
              variant="secondary"
              disabled={!currentPassword || !newPassword || newPassword !== confirmPassword}
              cancel={{ label: t("common.cancel"), onClick: onCancelPasswordChange }}
            />
          </form>
        )}
      </CardContent>
    </Card>
  );
}
