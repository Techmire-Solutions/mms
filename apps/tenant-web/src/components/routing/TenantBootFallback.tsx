import React from "react";
import RouteStatusFallback from "./RouteStatusFallback";

/**
 * Boot/suspense fallback for the tenant app that keeps the document-painted boot
 * heading on screen.
 *
 * The boot island in `index.html` shows a dark page title; React's first commits
 * replace it with a near-white skeleton, and that washout is rated at Speed Index
 * progress 0.00 instead of ~0.33 (`perf/SCORE-MODEL.md` §22.4). Rendering the same
 * heading through the loading states keeps the visual continuous until the
 * dashboard paints.
 *
 * Copy is deliberately the island's English boot title (kept in sync with
 * `index.html`) and is hidden for RTL, matching `.mms-boot-title`'s rule.
 */
export const TENANT_BOOT_TITLE = "Welcome back to your madrasa dashboard";

function isRtlDocument(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.getAttribute("dir") === "rtl";
}

export function TenantBootFallback({
  fullScreen = true,
  showHeading = true,
}: {
  fullScreen?: boolean;
  /** False on entry routes (login/2FA/apply), where the dashboard copy would be wrong. */
  showHeading?: boolean;
}): React.JSX.Element {
  return (
    <RouteStatusFallback
      fullScreen={fullScreen}
      heading={
        !showHeading || isRtlDocument() ? undefined : (
          <h1 className="text-xl md:text-2xl font-black tracking-tight m-0 text-foreground flex min-h-14 items-center">
            {TENANT_BOOT_TITLE}
          </h1>
        )
      }
    />
  );
}
