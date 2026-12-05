import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { PlatformLoginResponse, PlatformUserProfile } from "@mms/contracts";
import { normalizePlatformAdminPermissions } from "@mms/contracts";
import { apiFetch, apiJson } from "@/lib/apiClient";
import { queryClientInstance } from "@/lib/queryClient";
import { PLATFORM_AUTH_PATHS } from "@/lib/apiClientHelpers";
import { clearPersistedAuthUser } from "@/lib/contexts/authContextHelpers";
import { useTenant } from "@/lib/contexts/TenantContext";
import {
  clearBackgroundJobStorageLocal,
  registerBackgroundJobStorageKeyProvider,
} from "@/lib/backgroundJobs/backgroundJobStore";
import { clearPlatformNotificationAckStorage } from "@/platform/features/shell/lib/platformNotificationAckStorage";
import { PlatformSessionTimeoutWatcher } from "@/platform/features/auth/components/PlatformSessionTimeoutWatcher";
import type {
  PlatformAuthContextType,
  PlatformLoginOutcome,
} from "@/platform/features/auth/lib/platformAuthTypes";
export type {
  PlatformAuthContextType,
  PlatformLoginOutcome,
} from "@/platform/features/auth/lib/platformAuthTypes";

const normalizeSessionUser = (user: PlatformUserProfile): PlatformUserProfile => ({
  ...user,
  mustChangePassword: Boolean(user.mustChangePassword),
  permissions: normalizePlatformAdminPermissions(user.permissions),
});

const PlatformAuthContext = createContext<PlatformAuthContextType | undefined>(undefined);

export const PlatformAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isApex } = useTenant();
  const [platformUser, setPlatformUser] = useState<PlatformUserProfile | null>(null);
  const [isPlatformAuthenticated, setIsPlatformAuthenticated] = useState(false);
  const [isCheckingPlatformAuth, setIsCheckingPlatformAuth] = useState(isApex);
  const [isPlatformLoginSubmitting, setIsPlatformLoginSubmitting] = useState(false);
  const [platformAuthChecked, setPlatformAuthChecked] = useState(!isApex);

  // Tenant hosts never carry a platform session: clear it during render when apex is left.
  const [prevIsApex, setPrevIsApex] = useState(isApex);
  if (prevIsApex !== isApex) {
    setPrevIsApex(isApex);
    if (!isApex) {
      setPlatformUser(null);
      setIsPlatformAuthenticated(false);
      setPlatformAuthChecked(true);
      setIsCheckingPlatformAuth(false);
    }
  }

  const checkPlatformAuth = useCallback(async (): Promise<void> => {
    if (!isApex) return;

    // Always probe cookie session on apex so new tabs, deep links, and
    // post-setup / password-reset flows restore auth without a sessionStorage gate.
    // Logged-out probe returns 200 { user: null } (not 401) to avoid DevTools noise.
    // A failed probe is folded into a null session so every state update happens after
    // the first await (this runs from a mount effect).
    try {
      const platformSession = await apiJson<{ user: PlatformUserProfile | null }>(
        PLATFORM_AUTH_PATHS.me,
      ).catch(() => null);
      if (platformSession?.user) {
        setPlatformUser(normalizeSessionUser(platformSession.user));
        setIsPlatformAuthenticated(true);
      } else {
        setPlatformUser(null);
        setIsPlatformAuthenticated(false);
      }
    } finally {
      setPlatformAuthChecked(true);
      setIsCheckingPlatformAuth(false);
    }
  }, [isApex]);

  const platformLogin = useCallback(
    async (email: string, password: string): Promise<PlatformLoginOutcome> => {
      setIsPlatformLoginSubmitting(true);
      try {
        const res = await apiJson<PlatformLoginResponse>(PLATFORM_AUTH_PATHS.login, {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });

        if (res.requires2FA && res.challengeId) {
          // 2FA is required — do not authenticate until the code is verified.
          return { requires2FA: true, challengeId: res.challengeId, channel: res.channel };
        }

        clearPersistedAuthUser();
        const normalizedUser = normalizeSessionUser({
          ...res.user,
          mustChangePassword: Boolean(res.requirePasswordChange || res.user.mustChangePassword),
        });
        setPlatformUser(normalizedUser);
        setIsPlatformAuthenticated(true);
        setPlatformAuthChecked(true);
        return {
          requires2FA: false,
          requirePasswordChange: Boolean(normalizedUser.mustChangePassword),
        };
      } catch (error) {
        setPlatformUser(null);
        setIsPlatformAuthenticated(false);
        throw error;
      } finally {
        setIsPlatformLoginSubmitting(false);
      }
    },
    [],
  );

  const platformVerify2FA = useCallback(
    async (challengeId: string, code: string): Promise<{ requirePasswordChange?: boolean }> => {
      setIsPlatformLoginSubmitting(true);
      try {
        const res = await apiJson<{
          user: PlatformUserProfile;
          requirePasswordChange?: boolean;
        }>(PLATFORM_AUTH_PATHS.twoFactorVerify, {
          method: "POST",
          body: JSON.stringify({ challengeId, code }),
        });
        clearPersistedAuthUser();
        const normalizedUser = normalizeSessionUser({
          ...res.user,
          mustChangePassword: Boolean(res.requirePasswordChange || res.user.mustChangePassword),
        });
        setPlatformUser(normalizedUser);
        setIsPlatformAuthenticated(true);
        setPlatformAuthChecked(true);
        return { requirePasswordChange: Boolean(normalizedUser.mustChangePassword) };
      } catch (error) {
        setPlatformUser(null);
        setIsPlatformAuthenticated(false);
        throw error;
      } finally {
        setIsPlatformLoginSubmitting(false);
      }
    },
    [],
  );

  const platformResend2FA = useCallback(
    async (challengeId: string): Promise<{ success: boolean }> => {
      const res = await apiJson<{ success: boolean }>(PLATFORM_AUTH_PATHS.twoFactorResend, {
        method: "POST",
        body: JSON.stringify({ challengeId }),
      });
      return res;
    },
    [],
  );

  const [isExtendingPlatformSession, setIsExtendingPlatformSession] = useState(false);
  const extendPlatformSession = useCallback(async (): Promise<void> => {
    if (!isPlatformAuthenticated) return;
    setIsExtendingPlatformSession(true);
    try {
      await apiFetch(PLATFORM_AUTH_PATHS.sessionExtend, { method: "POST" });
    } finally {
      setIsExtendingPlatformSession(false);
    }
  }, [isPlatformAuthenticated]);

  const platformLogout = useCallback(async (): Promise<void> => {
    try {
      await apiFetch(PLATFORM_AUTH_PATHS.logout, { method: "POST" });
    } catch {
      /* clear client session even if logout request fails */
    } finally {
      queryClientInstance.clear();
      clearPersistedAuthUser();
      clearPlatformNotificationAckStorage(platformUser?.id);
      clearBackgroundJobStorageLocal();
      setPlatformUser(null);
      setIsPlatformAuthenticated(false);
      setPlatformAuthChecked(true);
    }
  }, [platformUser?.id]);

  // The apex console is single-admin per browser: scope the local job mirror to
  // a platform-specific key so it never collides with any tenant console's
  // store on the same origin.
  useEffect(() => {
    registerBackgroundJobStorageKeyProvider(() => "mms_platform_background_jobs_v2");
  }, []);

  useEffect(() => {
    void checkPlatformAuth();
  }, [checkPlatformAuth]);

  const value = useMemo(
    () => ({
      platformUser,
      isPlatformAuthenticated,
      isCheckingPlatformAuth,
      isPlatformLoginSubmitting,
      platformAuthChecked,
      platformLogin,
      platformVerify2FA,
      platformResend2FA,
      extendPlatformSession,
      isExtendingPlatformSession,
      platformLogout,
      checkPlatformAuth,
    }),
    [
      platformUser,
      isPlatformAuthenticated,
      isCheckingPlatformAuth,
      isPlatformLoginSubmitting,
      platformAuthChecked,
      platformLogin,
      platformVerify2FA,
      platformResend2FA,
      extendPlatformSession,
      isExtendingPlatformSession,
      platformLogout,
      checkPlatformAuth,
    ],
  );

  return (
    <PlatformAuthContext.Provider value={value}>
      <PlatformSessionTimeoutWatcher
        enabled={isApex && isPlatformAuthenticated}
        onTimeout={() => void platformLogout()}
        onExtend={extendPlatformSession}
        busy={isExtendingPlatformSession}
      />
      {children}
    </PlatformAuthContext.Provider>
  );
};
export function usePlatformAuth(): PlatformAuthContextType {
  const platformAuth = useContext(PlatformAuthContext);
  if (!platformAuth) {
    throw new Error("usePlatformAuth must be used within PlatformAuthProvider");
  }
  return platformAuth;
}
