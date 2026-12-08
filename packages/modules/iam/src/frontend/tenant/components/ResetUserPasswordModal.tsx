import { useState } from "react";
import {
  getPasswordPolicyHintKey,
  resetWorkspaceUserPasswordSchema,
  validatePasswordPolicy,
  type SystemUser,
} from "@mms/contracts";
import { KeyRound } from "lucide-react";
import { FormModal } from "@mms/fe-core/components/FormModal";
import { Field } from "@mms/ui/app/FormField";
import { PasswordInput } from "@mms/fe-core/components/PasswordInput";
import { Alert } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";
import { useGlobalSettings } from "../host/useGlobalSettings";

interface ResetUserPasswordModalProps {
  user: SystemUser;
  onClose: () => void;
  onReset: (temporaryPassword: string) => Promise<void>;
}

export function ResetUserPasswordModal({
  user,
  onClose,
  onReset,
}: ResetUserPasswordModalProps): React.JSX.Element {
  const { t } = useTranslation();
  const settings = useGlobalSettings();
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    temporaryPassword?: string;
    confirmation?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const guardSave = useSubmitGuard();

  const submitReset = async (): Promise<void> => {
    setError("");
    setFieldErrors({});
    const parsed = resetWorkspaceUserPasswordSchema.safeParse({ temporaryPassword });
    if (!parsed.success) {
      const msg = t("users.resetPasswordRequired");
      setFieldErrors({ temporaryPassword: msg });
      setError(msg);
      return;
    }
    if (temporaryPassword !== confirmation) {
      const msg = t("users.resetPasswordMismatch");
      setFieldErrors({ confirmation: msg });
      setError(msg);
      return;
    }
    const policy = validatePasswordPolicy(temporaryPassword, settings.passwordPolicy);
    if (!policy.valid) {
      const msg = policy.errorKey ? t(policy.errorKey) : policy.message;
      setFieldErrors({ temporaryPassword: msg });
      setError(msg);
      return;
    }

    setSubmitting(true);
    try {
      await onReset(temporaryPassword);
      onClose();
    } catch (resetError: unknown) {
      const mapped = mapApiFormError(resetError);
      if (mapped.fieldErrors?.temporaryPassword) {
        setFieldErrors({ temporaryPassword: mapped.fieldErrors.temporaryPassword });
      }
      const message =
        mapped.message?.trim() || (resetError instanceof Error ? resetError.message.trim() : "");
      setError(message || t("users.resetPasswordFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = (): Promise<void | undefined> => guardSave(() => submitReset());

  const policyHint = t(getPasswordPolicyHintKey(settings.passwordPolicy));

  return (
    <FormModal
      open
      onClose={onClose}
      title={t("users.resetPasswordTitle")}
      subtitle={t("users.resetPasswordSubtitle", { name: user.name })}
      icon={KeyRound}
      size="sm"
      error={error || undefined}
      cancelLabel={t("users.cancel")}
      saveLabel={submitting ? t("users.resetPasswordSubmitting") : t("users.resetPasswordSubmit")}
      isDirty={Boolean(temporaryPassword || confirmation)}
      discardUnsavedTitle={t("settings.unsavedChanges")}
      discardUnsavedDescription={t("common.discardUnsavedDescription")}
      discardConfirmLabel={t("common.yes")}
      discardCancelLabel={t("common.cancel")}
      onSave={() => {
        void handleReset();
      }}
      saving={submitting}
      saveDisabled={submitting || !temporaryPassword || !confirmation}
      formId="reset-user-password-form"
    >
      <form
        id="reset-user-password-form"
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleReset();
        }}
      >
        <Alert
          tone="warning"
          density="compact"
          title={t("users.resetPasswordWarningTitle")}
          description={t("users.resetPasswordWarningDescription")}
        />
        <Field
          id="reset-user-temporary-password"
          label={t("users.resetPasswordTemporaryLabel")}
          hint={policyHint}
          error={fieldErrors.temporaryPassword}
          required
        >
          <PasswordInput
            id="reset-user-temporary-password"
            name="temporaryPassword"
            autoComplete="new-password"
            aria-invalid={Boolean(fieldErrors.temporaryPassword)}
            value={temporaryPassword}
            onChange={(event) => {
              setTemporaryPassword(event.target.value);
              if (error) setError("");
              if (fieldErrors.temporaryPassword) {
                setFieldErrors((prev) => ({ ...prev, temporaryPassword: undefined }));
              }
            }}
            disabled={submitting}
          />
        </Field>
        <Field
          id="reset-user-confirm-password"
          label={t("users.resetPasswordConfirmLabel")}
          error={fieldErrors.confirmation}
          required
        >
          <PasswordInput
            id="reset-user-confirm-password"
            name="confirmTemporaryPassword"
            autoComplete="new-password"
            aria-invalid={Boolean(fieldErrors.confirmation)}
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value);
              if (error) setError("");
              if (fieldErrors.confirmation) {
                setFieldErrors((prev) => ({ ...prev, confirmation: undefined }));
              }
            }}
            disabled={submitting}
          />
        </Field>
      </form>
    </FormModal>
  );
}
