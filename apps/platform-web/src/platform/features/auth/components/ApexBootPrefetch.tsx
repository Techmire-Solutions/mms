import { useEffect } from "react";
import { usePlatformAuth } from "@/platform/features/auth/lib/PlatformAuthContext";
import { ensurePlatformEnglishModulePack } from "@mms/fe-core/i18n";
import { usePlatformSetupStatus } from "@/platform/features/auth/hooks/usePlatformSetupStatus";

let consoleChunksWarmed = false;

/**
 * Warms the authenticated console chunks once a platform session exists.
 *
 * A cold console load is otherwise serial: `/auth/me` → boot gate → shell chunk
 * → page chunk. Starting the shell + landing-page imports as soon as the session
 * is known removes one full network round-trip (each import is idempotent and
 * fails soft, so a warm never affects correctness).
 */
function warmConsoleChunks(): void {
  if (consoleChunksWarmed) return;
  consoleChunksWarmed = true;
  void ensurePlatformEnglishModulePack().catch(() => undefined);
  void import("@/platform/features/shell/components/PlatformPageShell").catch(() => undefined);
  void import("@/platform/features/dashboard/PlatformDashboardPage").catch(() => undefined);
}

/** Warms apex setup-status in parallel with platform auth on boot. */
export function ApexBootPrefetch(): null {
  usePlatformSetupStatus();
  const { platformUser, platformAuthChecked, isCheckingPlatformAuth } = usePlatformAuth();
  const authenticated = Boolean(platformUser) && platformAuthChecked && !isCheckingPlatformAuth;

  useEffect(() => {
    if (authenticated) warmConsoleChunks();
  }, [authenticated]);

  return null;
}
