import "./bootstrapZodCsp";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/App";
import "@/index.css";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { installChunkLoadRecovery } from "@/lib/chunkLoadRecovery";
import { isEntryPath } from "@mms/fe-core/config/routes";
import { hasSessionIndicator } from "@mms/fe-core/auth/authContextHelpers";
import { ensureEnglishModulePackForPath } from "@mms/fe-core/i18n";
import { bootPrefetchPaths, startBootPrefetch } from "@mms/fe-core/api/bootPrefetch";
import { runAfterFirstPaint } from "@/lib/runAfterFirstPaint";
import { activateDeferredStylesheet } from "@/lib/deferredStylesheetRuntime";

// Hashed chunk names change on every deploy while the PWA service worker keeps
// the tab on the current revision. A lazy route whose chunk vanished after a
// release would otherwise throw straight into the root boundary; reload once
// (throttled) instead. Registered before render so no dynamic import can race it.
installChunkLoadRecovery();

// Start the boot requests in parallel, here at the top of the entry module.
//
// The authenticated boot is otherwise serial — session, then settings + branding,
// then module access — and on a 150 ms-RTT mobile profile each leg costs ~0.5-1.3 s,
// which is what holds Speed Index near 6 s while FCP/LCP are already done at ~2 s
// (`perf/BASELINE.md` round 31). Issuing them from the app's own module graph (not
// an inline document script, which was prototyped and reverted for stalling the
// boot) means the requests start as soon as this module evaluates, and `apiFetch`
// consumes each one exactly once. Anything unset still takes the normal path.
if (typeof window !== "undefined" && window.location.pathname) {
  const host = window.location.hostname;
  const labels = host.split(".");
  const subdomain =
    labels.length > 1 && host !== "localhost" && !/^\d+\.\d+\.\d+\.\d+$/.test(host)
      ? (labels[0] ?? null)
      : null;
  // Skip when the visitor has no session indicator at all: an unauthenticated hit
  // on a protected path is redirected to /login *after* this module evaluates, so
  // the path alone cannot tell us. Prefetching then fires four requests the server
  // answers 401 (measured in production), which is pure waste on the most common
  // cold visit. `hasSessionIndicator` is the same signal the session sync uses.
  const mayHaveSession = hasSessionIndicator();
  if (mayHaveSession && !isEntryPath(window.location.pathname, { isApex: false })) {
    startBootPrefetch(bootPrefetchPaths(subdomain && subdomain !== "www" ? subdomain : null));
  }
}

// Deep links (bookmarks, refresh) start the tenant-module dictionary in parallel
// with the session check instead of waiting for auth to finish. Entry/login
// routes keep it off the payload entirely; failures fall back to the core pack.
if (
  typeof window !== "undefined" &&
  window.location.pathname &&
  !isEntryPath(window.location.pathname, { isApex: false })
) {
  void ensureEnglishModulePackForPath(window.location.pathname).catch(() => undefined);
}

// Error reporting is non-interactive: defer initialization until after first paint
// so Sentry and its network setup do not contend with initial rendering.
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
 * Tenant-host chrome: tenant favicon + theme before React mounts.
 * Kept async so initial script evaluation yields before React hydration (preserving
 * mobile Total Blocking Time <= 300ms) while guarding against offline/stale-chunk
 * rejection so root render is never blocked.
 */
async function applyBootChrome(): Promise<void> {
  try {
    const [{ applyTenantDocumentFavicon }, { applyAppTheme }] = await Promise.all([
      import("@/lib/documentFavicon"),
      import("@mms/fe-core/lib/brandingTheme"),
    ]);
    applyTenantDocumentFavicon({});
    applyAppTheme();
  } catch {
    // Non-fatal: never block root mount on initial chrome setup.
  }
}

// DEV ONLY: suppress the Recharts v3 false-positive dimension warnings that
// fire during mount. The global console must stay unpatched in production —
// a global monkey-patch can silently swallow unrelated warnings.
if (import.meta.env.DEV) {
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    if (
      typeof args[0] === "string" &&
      args[0].includes("The width(-1) and height(-1) of chart should be greater than 0")
    ) {
      return;
    }
    originalWarn(...args);
  };
}

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Failed to find the root element with ID 'root'.");
}

const app = (
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

async function bootstrap(): Promise<void> {
  activateDeferredStylesheet();
  void applyBootChrome();
  // Yield a macrotask boundary before React hydration so initial script evaluation and
  // root render never fuse into a single >50ms Long Task on throttled mobile CPUs.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  ReactDOM.createRoot(rootElement as HTMLElement).render(
    import.meta.env.DEV ? <React.StrictMode>{app}</React.StrictMode> : app,
  );

  // Register service worker deferred after first paint instead of eager injectRegister
  void import("@/lib/registerServiceWorkerDeferred").then(({ registerServiceWorkerDeferred }) => {
    registerServiceWorkerDeferred();
  });
}

void bootstrap();
