import { useState } from "react";
import { useTranslation } from "@mms/fe-core/i18n";
import { useTenantProfile } from "../host/useTenantProfile";
import { TENANT_PROFILE_KEY } from "../lib/profileTypes";
import { notify } from "@mms/fe-core/notify";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import {
  changePasswordBodySchema,
  requestLoginEmailChangeBodySchema,
  confirmLoginEmailChangeBodySchema,
  validatePasswordPolicy,
} from "@mms/contracts";
import { useGlobalSettings } from "../host/useGlobalSettings";
import { tsrClient } from "@mms/fe-core/api/tsRest";
import { apiContractError, assertContractOk } from "@mms/fe-core/api/contractError";
import { mapZodFormErrors } from "@mms/fe-core/forms/mapZodFormErrors";
import { mapApiFormError } from "@mms/fe-core/forms/serverFormErrors";
import { translateValidationMessage } from "@mms/fe-core/forms/translateValidationMessage";
import { useSubmitGuard } from "@mms/fe-core/forms/useSubmitGuard";

export function useAccountProfileSecurityActions() {
  const { t } = useTranslation();
  const { checkUserAuth } = useAuth();
  const globalSettings = useGlobalSettings();
  const queryClient = useQueryClient();
  const { refetch } = useTenantProfile();

  const [newLoginEmail, setNewLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [loginEmailBusy, setLoginEmailBusy] = useState(false);
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const guardSecurity = useSubmitGuard();

  const requestLoginEmailMutation = tsrClient.auth.requestLoginEmail.useMutation();
  const confirmLoginEmailMutation = tsrClient.auth.confirmLoginEmail.useMutation();
  const changePasswordMutation = tsrClient.auth.changePassword.useMutation();

  const handleRequestLoginEmail = async (): Promise<void> => {
    await guardSecurity(async () => {
      setLoginEmailBusy(true);
      setDevCode(null);
      setEmailErrors({});
      try {
        const payload = {
          newLoginEmail: newLoginEmail.trim(),
          currentPassword: loginPassword,
        };
        const checked = requestLoginEmailChangeBodySchema.safeParse(payload);
        if (!checked.success) {
          setEmailErrors(
            mapZodFormErrors(checked.error, (msg) => translateValidationMessage(msg, t)),
          );
          notify.error(t("common.formPleaseFixErrors"));
          return;
        }
        const response = await requestLoginEmailMutation.mutateAsync({
          body: checked.data,
        });
        if (response.status !== 200) {
          throw apiContractError(
            response,
            response.status === 401 ? t("account.wrongPassword") : t("errors.boundary.description"),
          );
        }
        setChallengeId(response.body.challengeId);
        if (response.body.devCode) setDevCode(response.body.devCode);
        notify.success(t("account.sendCode"));
      } catch (error: unknown) {
        const mapped = mapApiFormError(error, (msg) => translateValidationMessage(msg, t));
        if (mapped.fieldErrors) setEmailErrors(mapped.fieldErrors);
        const message =
          mapped.message ||
          (error instanceof Error
            ? error.message || t("errors.boundary.description")
            : t("errors.boundary.description"));
        notify.error(message);
      } finally {
        setLoginEmailBusy(false);
      }
    });
  };

  const handleConfirmLoginEmail = async (): Promise<void> => {
    if (!challengeId) return;
    await guardSecurity(async () => {
      setLoginEmailBusy(true);
      setEmailErrors({});
      try {
        const checked = confirmLoginEmailChangeBodySchema.safeParse({
          challengeId,
          code: verifyCode,
        });
        if (!checked.success) {
          setEmailErrors(
            mapZodFormErrors(checked.error, (msg) => translateValidationMessage(msg, t)),
          );
          notify.error(t("common.formPleaseFixErrors"));
          return;
        }
        const response = await confirmLoginEmailMutation.mutateAsync({
          body: checked.data,
        });
        assertContractOk(response, t("errors.boundary.description"));
        setChallengeId(null);
        setVerifyCode("");
        setNewLoginEmail("");
        setLoginPassword("");
        setDevCode(null);
        setShowEmailForm(false);
        await checkUserAuth();
        await queryClient.invalidateQueries({ queryKey: TENANT_PROFILE_KEY });
        await refetch();
        notify.success(t("account.loginEmailChanged"));
      } catch (error: unknown) {
        const mapped = mapApiFormError(error, (msg) => translateValidationMessage(msg, t));
        if (mapped.fieldErrors) setEmailErrors(mapped.fieldErrors);
        const message =
          mapped.message ||
          (error instanceof Error
            ? error.message || t("errors.boundary.description")
            : t("errors.boundary.description"));
        notify.error(message);
      } finally {
        setLoginEmailBusy(false);
      }
    });
  };

  const handleChangePassword = async (): Promise<void> => {
    if (newPassword !== confirmPassword) {
      setPasswordErrors({ confirmPassword: t("account.passwordMismatch") });
      notify.error(t("account.passwordMismatch"));
      return;
    }
    await guardSecurity(async () => {
      setPasswordBusy(true);
      setPasswordErrors({});
      try {
        const checked = changePasswordBodySchema.safeParse({
          currentPassword,
          newPassword,
        });
        if (!checked.success) {
          setPasswordErrors(
            mapZodFormErrors(checked.error, (msg) => translateValidationMessage(msg, t)),
          );
          notify.error(t("common.formPleaseFixErrors"));
          return;
        }
        const policy = validatePasswordPolicy(newPassword, globalSettings.passwordPolicy);
        if (!policy.valid) {
          const policyMsg = policy.errorKey
            ? t(policy.errorKey)
            : (policy.message ?? t("common.formPleaseFixErrors"));
          setPasswordErrors({ newPassword: policyMsg });
          notify.error(policyMsg);
          return;
        }
        const response = await changePasswordMutation.mutateAsync({
          body: checked.data,
        });
        if (response.status !== 200) {
          throw apiContractError(
            response,
            response.status === 401 ? t("account.wrongPassword") : t("errors.boundary.description"),
          );
        }
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setShowPasswordForm(false);
        notify.success(t("account.passwordChanged"));
      } catch (error: unknown) {
        const mapped = mapApiFormError(error, (msg) => translateValidationMessage(msg, t));
        if (mapped.fieldErrors) setPasswordErrors(mapped.fieldErrors);
        const message =
          mapped.message ||
          (error instanceof Error
            ? error.message || t("errors.boundary.description")
            : t("errors.boundary.description"));
        notify.error(message);
      } finally {
        setPasswordBusy(false);
      }
    });
  };

  const handleCancelLoginEmailRequest = (): void => {
    setShowEmailForm(false);
    setNewLoginEmail("");
    setLoginPassword("");
    setEmailErrors({});
  };

  const handleCancelLoginEmailConfirm = (): void => {
    setShowEmailForm(false);
    setNewLoginEmail("");
    setLoginPassword("");
    setChallengeId(null);
    setVerifyCode("");
    setEmailErrors({});
  };

  const handleCancelPasswordChange = (): void => {
    setShowPasswordForm(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordErrors({});
  };

  const isSecurityDirty = Boolean(
    newLoginEmail ||
    loginPassword ||
    verifyCode ||
    currentPassword ||
    newPassword ||
    confirmPassword,
  );
  const discardSecurityDrafts = (): void => {
    handleCancelLoginEmailConfirm();
    handleCancelPasswordChange();
  };

  return {
    newLoginEmail,
    loginPassword,
    challengeId,
    verifyCode,
    devCode,
    loginEmailBusy,
    emailErrors,
    currentPassword,
    newPassword,
    confirmPassword,
    passwordBusy,
    passwordErrors,
    showEmailForm,
    showPasswordForm,
    isSecurityDirty,
    setNewLoginEmail: (val: string) => {
      setNewLoginEmail(val);
      if (emailErrors.newLoginEmail) setEmailErrors((p) => ({ ...p, newLoginEmail: "" }));
    },
    setLoginPassword: (val: string) => {
      setLoginPassword(val);
      if (emailErrors.currentPassword) setEmailErrors((p) => ({ ...p, currentPassword: "" }));
    },
    setVerifyCode: (val: string) => {
      setVerifyCode(val);
      if (emailErrors.code) setEmailErrors((p) => ({ ...p, code: "" }));
    },
    setCurrentPassword: (val: string) => {
      setCurrentPassword(val);
      if (passwordErrors.currentPassword) setPasswordErrors((p) => ({ ...p, currentPassword: "" }));
    },
    setNewPassword: (val: string) => {
      setNewPassword(val);
      if (passwordErrors.newPassword) setPasswordErrors((p) => ({ ...p, newPassword: "" }));
    },
    setConfirmPassword: (val: string) => {
      setConfirmPassword(val);
      if (passwordErrors.confirmPassword) setPasswordErrors((p) => ({ ...p, confirmPassword: "" }));
    },
    setShowEmailForm,
    setShowPasswordForm,
    discardSecurityDrafts,
    handleRequestLoginEmail,
    handleConfirmLoginEmail,
    handleChangePassword,
    handleCancelLoginEmailRequest,
    handleCancelLoginEmailConfirm,
    handleCancelPasswordChange,
  };
}
