import React from "react";
import {
  parseSessionTimeoutMinutes,
  resolveTenantSessionPolicy,
  translateApp,
} from "@mms/contracts";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { useGlobalSettings } from "@/tenant/hooks/useGlobalSettings";
import { useIdleTimer } from "@mms/fe-core/hooks/useIdleTimer";
import { notify } from "@mms/fe-core/notify";
import { ModuleOverlayBusyFallback } from "@mms/fe-core/components/ModuleOverlayBusyFallback";

/**
 * The warning dialog is interaction-only: it never paints during boot and only
 * mounts once the idle window actually enters its warning phase. Loading the
 * `@mms/ui` modal stack through `React.lazy` keeps the dialog/alert-dialog
 * primitives out of the app shell's first-paint closure.
 */
const LazySessionTimeoutModal = React.lazy(() =>
  import("@mms/fe-core/components/SessionTimeoutModal").then((m) => ({
    default: m.SessionTimeoutModal,
  })),
);

/**
 * Dynamic inactivity timeout for tenant sessions.
 *
 * The idle window comes from the workspace's `sessionTimeout` global setting
 * (enforced server-side); the client shows a countdown warning shortly before the
 * deadline and offers "stay signed in" (sliding extension via `/api/auth/session/extend`).
 *
 * Returns the warning modal (or null) for the layout to render.
 */
export function useSessionTimeout(): React.JSX.Element | null {
  const { isAuthenticated, logout, extendSession, isExtendingSession } = useAuth();
  const settings = useGlobalSettings();
  const language = settings.language;
  const policy = resolveTenantSessionPolicy(parseSessionTimeoutMinutes(settings.sessionTimeout));

  const handleTimeout = (): void => {
    notify.info(translateApp("global.sessionEndedTitle", language), {
      description: translateApp("global.sessionEndedDesc", language),
    });
    logout();
  };

  const { remainingMs, isWarning, reset } = useIdleTimer({
    enabled: isAuthenticated,
    timeoutMs: policy.idleMs,
    warnBeforeMs: policy.warnBeforeMs,
    onTimeout: handleTimeout,
  });

  const handleExtend = (): void => {
    void extendSession().then(
      () => reset(),
      () => reset(), // still relax the client timer even if the extend call fails
    );
  };

  if (!isWarning) return null;

  return (
    <React.Suspense fallback={<ModuleOverlayBusyFallback />}>
      <LazySessionTimeoutModal
        open
        remainingMs={remainingMs}
        onExtend={handleExtend}
        onSignOut={handleTimeout}
        busy={isExtendingSession}
      />
    </React.Suspense>
  );
}
