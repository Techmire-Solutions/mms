import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { NotificationChannel } from "@mms/contracts";
import PlatformAuthLayout from "@/platform/features/auth/components/PlatformAuthLayout";
import { EntryPageHead, formatEntryTitle } from "@mms/fe-core/entry";
import { useSignInCredentialsForm } from "@/components/entry/useSignInCredentialsForm";
import { createEmptyOtp, isOtpComplete } from "@mms/ui/input/OtpInput";
import { useResendCountdown } from "@mms/fe-core/hooks/useResendCountdown";
import {
  usePlatformAuth,
  type PlatformLoginOutcome,
} from "@/platform/features/auth/lib/PlatformAuthContext";
import { getPlatformErrorMessage } from "@/platform/features/auth/lib/platformAuthErrors";
import { ROUTES } from "@/lib/config/routes";
import { useTranslation } from "@mms/fe-core/i18n";
import { useReducedMotion } from "@mms/ui/app/useReducedMotion";
import { PlatformCredentialsStep } from "@/platform/features/auth/steps/PlatformCredentialsStep";
import { PlatformTwoFactorStep } from "@/platform/features/auth/steps/PlatformTwoFactorStep";

type SignInStep = "credentials" | "twoFactor";

/** Apex-only sign-in for platform super-users who can provision and manage madrasas. */
export default function PlatformSignIn(): React.JSX.Element {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const { platformLogin, platformVerify2FA, platformResend2FA, isPlatformLoginSubmitting } =
    usePlatformAuth();

  const [step, setStep] = useState<SignInStep>("credentials");
  const [challengeId, setChallengeId] = useState("");
  const [challengeChannel, setChallengeChannel] = useState<NotificationChannel | undefined>();
  const [code, setCode] = useState(createEmptyOtp);
  const [codeError, setCodeError] = useState<string | undefined>();
  const [resendCycle, setResendCycle] = useState(0);

  const {
    emailFieldId,
    passwordFieldId,
    email,
    password,
    fieldErrors,
    error,
    setError,
    hasEmail,
    onEmailChange,
    onPasswordChange,
    validate,
  } = useSignInCredentialsForm({
    t,
    emailFieldId: "platform-email",
    passwordFieldId: "platform-password",
  });

  const resendCountdown = useResendCountdown(step === "twoFactor", 30, resendCycle);
  const isComplete = isOtpComplete(code);

  const pageTitle = formatEntryTitle(t("platform.signInTitle"), t("entry.productName"));

  const handleCredentialsSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!validate()) return;
    try {
      const outcome: PlatformLoginOutcome = await platformLogin(email.trim(), password);
      if (outcome.requires2FA) {
        setChallengeId(outcome.challengeId);
        setChallengeChannel(outcome.channel);
        setCode(createEmptyOtp());
        setCodeError(undefined);
        setError(null);
        setResendCycle((c) => c + 1);
        setStep("twoFactor");
        return;
      }
      if (outcome.requirePasswordChange) {
        navigate(ROUTES.platformForcePasswordChange, { replace: true });
      }
    } catch (err) {
      setError(getPlatformErrorMessage(err, t));
    }
  };

  const handleCodeSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);
    if (!isComplete) {
      setCodeError(t("auth.otpIncomplete"));
      return;
    }
    setCodeError(undefined);
    try {
      const outcome = await platformVerify2FA(challengeId, code.join(""));
      if (outcome && outcome.requirePasswordChange) {
        navigate(ROUTES.platformForcePasswordChange, { replace: true });
      }
    } catch (err) {
      setError(getPlatformErrorMessage(err, t));
      setCode(createEmptyOtp());
    }
  };

  const handleResend = async (): Promise<void> => {
    setError(null);
    try {
      await platformResend2FA(challengeId);
      setCode(createEmptyOtp());
      setResendCycle((c) => c + 1);
    } catch (err) {
      setError(getPlatformErrorMessage(err, t));
    }
  };

  const backToCredentials = (): void => {
    setStep("credentials");
    setChallengeId("");
    setChallengeChannel(undefined);
    setCode(createEmptyOtp());
    setCodeError(undefined);
    setError(null);
  };

  const subtitle = (() => {
    if (step !== "twoFactor") return t("platform.signInSubtitle");
    switch (challengeChannel) {
      case "sms":
        return t("auth.twoFactorSubtitleSms");
      case "both":
        return t("auth.twoFactorSubtitleBoth");
      case "email":
      default:
        return t("platform.twoFactorSubtitle");
    }
  })();

  return (
    <>
      <EntryPageHead title={pageTitle} description={t("entry.meta.platformSignIn")} />
      <PlatformAuthLayout
        title={step === "twoFactor" ? t("auth.twoFactorTitle") : t("platform.signInTitle")}
        subtitle={subtitle}
      >
        {step === "credentials" ? (
          <PlatformCredentialsStep
            onSubmit={handleCredentialsSubmit}
            isSubmitting={isPlatformLoginSubmitting}
            reducedMotion={reducedMotion}
            error={error}
            emailFieldId={emailFieldId}
            passwordFieldId={passwordFieldId}
            email={email}
            password={password}
            hasEmail={hasEmail}
            fieldErrors={fieldErrors}
            onEmailChange={onEmailChange}
            onPasswordChange={onPasswordChange}
          />
        ) : (
          <PlatformTwoFactorStep
            onSubmit={handleCodeSubmit}
            isSubmitting={isPlatformLoginSubmitting}
            reducedMotion={reducedMotion}
            error={error}
            code={code}
            onCodeChange={(next) => {
              setCode(next);
              if (codeError) setCodeError(undefined);
              if (error) setError(null);
            }}
            codeError={codeError}
            isComplete={isComplete}
            resendCountdown={resendCountdown}
            onResend={() => void handleResend()}
            onBackToCredentials={backToCredentials}
          />
        )}
      </PlatformAuthLayout>
    </>
  );
}
