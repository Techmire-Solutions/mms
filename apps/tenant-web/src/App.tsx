import React, { useEffect, Suspense, useState } from "react";
import { SETTINGS_PREVIEW_EVENT } from "@mms/fe-core/lib/settingsPreview";
import { useAuth } from "@mms/fe-core/auth/AuthContext";
import { queryClientInstance } from "@mms/fe-core/query/queryClient";
import { isEntryPath } from "@mms/fe-core/config/routes";
import { ensureEnglishModulePackForPath } from "@mms/fe-core/i18n";
import { shouldShowUserNotRegisteredOverlay } from "@/lib/contexts/authErrorOverlay";
import { TenantBootFallback } from "@/components/routing/TenantBootFallback";
import { AppProviders } from "@/providers/AppProviders";
import RouterBridge from "@mms/fe-core/routing/RouterBridge";
import { preloadLoginOnEntryBoot } from "@/tenant/routes/preloadLogin";
import { runAfterFirstPaint } from "@/lib/runAfterFirstPaint";
import { prefetchRouteForPath } from "@/lib/routing/routePrefetch";
import { useLocation } from "react-router-dom";

const tenantRoutesPromise =
  import.meta.env.MODE === "test" ? null : import("@/tenant/routes/TenantRoutes");
const TenantRoutes = React.lazy(
  () => tenantRoutesPromise ?? import("@/tenant/routes/TenantRoutes"),
);
const UserNotRegisteredError = React.lazy(
  () => import("@/components/routing/UserNotRegisteredError"),
);

runAfterFirstPaint(preloadLoginOnEntryBoot);

const LazyNetworkStatusIndicator = React.lazy(() =>
  import("@mms/fe-core/components/NetworkStatusIndicator").then((m) => ({
    default: m.NetworkStatusIndicator,
  })),
);

const AuthenticatedTenant = (): React.JSX.Element | null => {
  const { isLoadingAuth, authError, authChecked, isAuthenticated } = useAuth();

  const location = useLocation();
  const pathname =
    location?.pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
  const isEntry = pathname !== "" && isEntryPath(pathname, { isApex: false });
  const [loadedPackPath, setLoadedPackPath] = useState<string | null>(null);
  const modulePackReady = !isAuthenticated || isEntry || loadedPackPath === pathname;

  // Login/2FA/forgot render from the core English pack. The dashboard landing
  // route needs only dashboard/reports strings; every other module route loads
  // the full tenant pack before the shell mounts. Packs merge, so navigating
  // back and forth never drops keys.
  useEffect(() => {
    if (!isAuthenticated || isEntry) return;
    let active = true;
    void ensureEnglishModulePackForPath(pathname)
      .catch(() => {
        /* keep the core pack usable if the module chunk fails */
      })
      .finally(() => {
        if (active) setLoadedPackPath(pathname);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, isEntry, pathname]);

  // Start the module-access snapshot and the current page chunk as soon as the
  // session is known, instead of waiting for the lazy route tree to mount and
  // its `ModuleAccessRoute` gate to resolve. Both are cached/idempotent, so the
  // gates below hit warm data instead of adding a round-trip before first paint.
  useEffect(() => {
    if (!isAuthenticated || isEntry) return;
    void import("@mms/fe-core/query/moduleAccessQuery").then(({ moduleAccessQueryOptions }) =>
      queryClientInstance.prefetchQuery(moduleAccessQueryOptions(true)),
    );
    prefetchRouteForPath(pathname);
  }, [isAuthenticated, isEntry, pathname]);
  const bootLoading = !isEntry && isLoadingAuth && !authChecked;
  if (bootLoading) {
    return <TenantBootFallback fullScreen />;
  }

  if (!modulePackReady) {
    return <TenantBootFallback fullScreen showHeading={!isEntry} />;
  }

  if (
    shouldShowUserNotRegisteredOverlay({
      isTenantHost: true,
      pathname,
      authErrorType: authError?.type,
    })
  ) {
    return (
      <Suspense fallback={<TenantBootFallback fullScreen />}>
        <UserNotRegisteredError />
      </Suspense>
    );
  }

  return (
    <>
      <RouterBridge />
      <Suspense fallback={<TenantBootFallback fullScreen showHeading={!isEntry} />}>
        <TenantRoutes />
      </Suspense>
      <Suspense fallback={null}>
        <LazyNetworkStatusIndicator />
      </Suspense>
    </>
  );
};

function App(): React.JSX.Element {
  useEffect(() => {
    const applyTheme = () =>
      import("@mms/fe-core/lib/brandingTheme").then(({ applyAppTheme }) => applyAppTheme());

    void applyTheme();

    const onThemeUpdate = () => {
      void applyTheme();
    };
    window.addEventListener("local-database-update", onThemeUpdate);
    window.addEventListener(SETTINGS_PREVIEW_EVENT, onThemeUpdate);

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      void applyTheme();
    };
    mediaQuery.addEventListener("change", listener);

    return () => {
      window.removeEventListener("local-database-update", onThemeUpdate);
      window.removeEventListener(SETTINGS_PREVIEW_EVENT, onThemeUpdate);
      mediaQuery.removeEventListener("change", listener);
    };
  }, []);

  return (
    <AppProviders>
      <AuthenticatedTenant />
    </AppProviders>
  );
}

export default App;
