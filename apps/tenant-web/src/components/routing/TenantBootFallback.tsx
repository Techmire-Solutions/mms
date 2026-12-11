import React, { useEffect, useState } from "react";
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

/**
 * True once `applyAppTheme()` has written the resolved scheme onto `:root`.
 *
 * The theme tokens switch on `:root:has(> head > meta[name="color-scheme"][content="light"|"dark"])`,
 * and the document ships `content="light dark"` so neither variant matches before
 * the runtime syncs that meta. Painting the shell in that window uses the default
 * palette — which is also how axe measured grey-on-white sidebar text at 2.5:1 on
 * `/users` (`perf/BASELINE.md`, round 31). Waiting for the settled theme keeps the
 * fallback on the real palette instead.
 */
function useThemeSettled(): boolean {
  const [settled, setSettled] = useState<boolean>(() => {
    if (typeof document === "undefined") return true;
    return document.documentElement.dataset.theme !== undefined;
  });

  useEffect(() => {
    if (settled) return;
    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.theme !== undefined) setSettled(true);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, [settled]);

  return settled;
}

export function TenantBootFallback({
  fullScreen = true,
  showHeading = true,
}: {
  fullScreen?: boolean;
  /** False on entry routes (login/2FA/apply), where the dashboard copy would be wrong. */
  showHeading?: boolean;
}): React.JSX.Element {
  const themeSettled = useThemeSettled();

  if (!themeSettled) {
    // Nothing visible: the document-painted island is still on screen behind this
    // tree, so holding the first shell commit keeps its heading and palette.
    return <></>;
  }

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
