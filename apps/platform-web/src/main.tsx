import "./bootstrapZodCsp";
import "@/lib/print/registerPrintBranding";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/App";
import "@/index.css";
import { getAppDomain } from "@mms/fe-core/config/tenantConfig";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { applyApexPlatformTheme } from "@mms/fe-core/lib/apexPlatformTheme";
import {
  getPlatformBrandingAsBrandingSettings,
  hydratePlatformBranding,
} from "@mms/fe-core/lib/platformBrandingStore";
import { cleanupLegacyServiceWorkers, installChunkLoadRecovery } from "@/lib/chunkLoadRecovery";
import { applyPlatformDocumentFavicon } from "@/lib/documentFavicon";
import { runAfterFirstPaint } from "@/lib/runAfterFirstPaint";
import { ROUTES } from "@/lib/config/routes";
import { ensurePlatformEnglishModulePack } from "@mms/fe-core/i18n";
import { mergeLanguagePack } from "@mms/contracts";
import { APP_TRANSLATIONS_EN_CORE_DEFERRED } from "@mms/contracts/translations/en-core-deferred";

// The operator console renders the admin/platform namespaces (`platform.*`,
// `settings.*`, `fields.*`, …) on its first commits, so it merges the deferred
// half of the core dictionary synchronously. The tenant app loads the same file on
// demand instead — its boot shell never renders those surfaces
// (scripts/i18n/gen-core-split.mjs).
mergeLanguagePack("en", APP_TRANSLATIONS_EN_CORE_DEFERRED as unknown as Record<string, string>);

installChunkLoadRecovery();

// Console deep links start the tenant-module dictionary alongside the session
// check; the public entry routes (login/2FA/forgot/setup) keep it out of their
// payload and render from the core pack.
const platformPublicPaths = new Set<string>([
  ROUTES.home,
  ROUTES.login,
  ROUTES.platformLogin,
  ROUTES.platformForcePasswordChange,
  ROUTES.tenantNotFound,
  ROUTES.forgotPassword,
  ROUTES.platformForgotPassword,
  ROUTES.twoFactor,
]);
if (
  typeof window !== "undefined" &&
  window.location.pathname &&
  !platformPublicPaths.has(window.location.pathname)
) {
  void ensurePlatformEnglishModulePack().catch(() => undefined);
}
// Evict any legacy pre-split Service Worker and Workbox caches from the apex origin.
void cleanupLegacyServiceWorkers();

runAfterFirstPaint(() => {
  void import("@mms/fe-core/reporting/clientErrorReporting").then(({ initErrorReporting }) =>
    initErrorReporting(),
  );
  // Production-only CLS sampling for the locale/route layout-shift follow-up.
  void import("@mms/fe-core/reporting").then(({ initWebVitalsReporter }) =>
    initWebVitalsReporter({ enabled: import.meta.env.PROD, sampleRate: 0.05 }),
  );
});

/**
 * Applies the branding cached in `localStorage` (`platformBrandingStore` hydrates
 * its state synchronously from it) so favicon + display mode are correct before
 * the first React paint. Never touches the network — the fresh instance branding
 * is fetched after first paint, and the store notifies subscribers when it lands.
 */
function applyCachedBootChrome(): void {
  try {
    const branding = getPlatformBrandingAsBrandingSettings();
    applyPlatformDocumentFavicon({
      faviconUrl: branding.faviconUrl,
      logoUrl: branding.logoUrl,
      productName: branding.madrasaName,
      primaryColor: branding.primaryColor,
    });
    applyApexPlatformTheme("en");
  } catch {
    applyPlatformDocumentFavicon();
    applyApexPlatformTheme("en");
  }
}

if (import.meta.env.DEV) {
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    if (
      typeof args[0] === "string" &&
      args[0].includes("The width(-1) and height(-1) of chart should be greater than 0")
    )
      return;
    originalWarn(...args);
  };
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Failed to find the root element with ID 'root'.");
const app = (
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

// First paint must not wait on the branding RTT: apply cached chrome, mount
// React, then hydrate the live branding after paint. `runAfterFirstPaint` falls
// back to a short timeout when `requestIdleCallback` is unavailable.
applyCachedBootChrome();
void getAppDomain();
ReactDOM.createRoot(rootElement as HTMLElement).render(
  import.meta.env.DEV ? <React.StrictMode>{app}</React.StrictMode> : app,
);

runAfterFirstPaint(() => {
  void hydratePlatformBranding()
    .then(() => applyCachedBootChrome())
    .catch(() => {
      // Cache/default chrome stays in place when the endpoint is unreachable.
    });
});
