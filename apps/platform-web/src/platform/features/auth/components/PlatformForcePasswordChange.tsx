import React, { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Button } from "@mms/ui/button/Button";
import { PasswordStrengthMeter } from "@mms/fe-core/components/PasswordStrengthMeter";
import { useTranslation } from "@mms/fe-core/i18n";
import PlatformAuthLayout from "@/platform/features/auth/components/PlatformAuthLayout";
import {
  AuthPasswordField,
  AuthStatusBanner,
  AuthSubmitButton,
  EntryPageHead,
  formatEntryTitle,
} from "@/components/entry";
import RouteStatusFallback from "@/components/routing/RouteStatusFallback";
import { usePlatformAuth } from "@/platform/features/auth/lib/PlatformAuthContext";
import { getPlatformErrorMessage } from "@/platform/features/auth/lib/platformAuthErrors";
import { useUpdatePlatformPassword } from "@/platform/features/account/hooks/usePlatformProfile";
import {
  getPlatformPasswordError,
  getPlatformPasswordMatchError,
} from "@/platform/features/shell/lib/platformValidation";
import { notify } from "@/lib/notify";
import { ROUTES } from "@/lib/config/routes";

const CURRENT_PASSWORD_ID = "platform-force-current-password";
const NEW_PASSWORD_ID = "platform-force-new-password";
const CONFIRM_PASSWORD_ID = "platform-force-confirm-password";

/**
 * Mandatory first-login password rotation screen for Platform Console operators
 * provisioned with a temporary password (`mustChangePassword === true`).
 */
export default function PlatformForcePasswordChange(): React.JSX.Element {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    platformUser,
    isPlatformAuthenticated,
    platformAuthChecked,
    isCheckingPlatformAuth,
    checkPlatformAuth,
    platformLogout,
  } = usePlatformAuth();
  const updatePassword = useUpdatePlatformPassword();
  const submittingRef = useRef(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!platformAuthChecked || isCheckingPlatformAuth) {
    return <RouteStatusFallback fullScreen />;
  }

  if (!isPlatformAuthenticated) {
    return <Navigate to={ROUTES.platformLogin} replace />;
  }

  if (!platformUser?.mustChangePassword) {
    return <Navigate to={ROUTES.platformDashboard} replace />;
  }

  const isBusy = updatePassword.isPending;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (submittingRef.current || isBusy) return;
    setError(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError(t("auth.passwordRequired"));
      return;
    }

    const matchError = getPlatformPasswordMatchError(newPassword, confirmPassword, t);
    if (matchError) {
      setError(matchError);
      return;
    }

    const policyError = getPlatformPasswordError(newPassword, t);
    if (policyError) {
      setError(policyError);
      return;
    }

    submittingRef.current = true;
    try {
      await updatePassword.mutateAsync({ currentPassword, newPassword });
      await checkPlatformAuth();
      notify.success(t("platform.profilePasswordUpdated"));
      navigate(ROUTES.platformDashboard, { replace: true });
    } catch (err: unknown) {
      setError(getPlatformErrorMessage(err, t));
    } finally {
      submittingRef.current = false;
    }
  };

  const pageTitle = formatEntryTitle(t("account.forcePasswordTitle"), t("entry.productName"));

  return (
    <>
      <EntryPageHead title={pageTitle} description={t("account.forcePasswordBody")} />
      <PlatformAuthLayout
        title={t("account.forcePasswordTitle")}
        subtitle={t("account.forcePasswordBody")}
      >
        <form
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
          aria-busy={isBusy}
          className="space-y-4 text-start"
        >
          <AuthStatusBanner variant="warning" message={t("account.forcePasswordBody")} />
          {error ? <AuthStatusBanner message={error} /> : null}

          <fieldset disabled={isBusy} className="m-0 min-w-0 space-y-4 border-0 p-0">
            <AuthPasswordField
              id={CURRENT_PASSWORD_ID}
              label={t("platform.profileCurrentPassword")}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(val) => {
                setCurrentPassword(val);
                if (error) setError(null);
              }}
            />

            <div className="space-y-2">
              <AuthPasswordField
                id={NEW_PASSWORD_ID}
                label={t("platform.profileNewPassword")}
                autoComplete="new-password"
                value={newPassword}
                onChange={(val) => {
                  setNewPassword(val);
                  if (error) setError(null);
                }}
              />
              <PasswordStrengthMeter password={newPassword} />
            </div>

            <AuthPasswordField
              id={CONFIRM_PASSWORD_ID}
              label={t("platform.profileConfirmPassword")}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(val) => {
                setConfirmPassword(val);
                if (error) setError(null);
              }}
            />

            <AuthSubmitButton
              busy={isBusy}
              busyLabel={t("common.loading")}
              label={t("platform.profileChangePassword")}
            />

            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => void platformLogout()}
              >
                {t("platform.signOut")}
              </Button>
            </div>
          </fieldset>
        </form>
      </PlatformAuthLayout>
    </>
  );
}
