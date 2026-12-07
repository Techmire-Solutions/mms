import React, { useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ROUTES, TENANT_APP_PATHS } from "@/lib/config/routes";
import PlatformBootGate, {
  PlatformFallbackRoute,
} from "@/platform/features/auth/components/PlatformBootGate";
import { PlatformFirstRunGate } from "@/platform/features/auth/components/PlatformFirstRunGate";
import RouteStatusFallback from "@/components/routing/RouteStatusFallback";
import {
  PlatformAuthProvider,
  usePlatformAuth,
} from "@/platform/features/auth/lib/PlatformAuthContext";
import { ensurePlatformEnglishModulePack } from "@mms/fe-core/i18n";
import { ApexBootPrefetch } from "@/platform/features/auth/components/ApexBootPrefetch";
import {
  PLATFORM_CONSOLE_GROUPS,
  type ApexConsoleEntry,
  type ApexConsoleGroup,
} from "@/platform/routes/apexRouteRegistry";

/**
 * The motion runtime is only rendered by authenticated console routes. Keeping
 * the import lazy means the public entry routes (login, 2FA, forgot-password,
 * onboarding) never download `vendor-motion`.
 */
const MotionPreferences = React.lazy(() =>
  import("@mms/fe-core/components/MotionPreferences").then((m) => ({
    default: m.MotionPreferences,
  })),
);

/** Console layout boundary: loads the motion runtime, then renders the group. */
function ConsoleMotionBoundary(): React.JSX.Element {
  return (
    <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
      <MotionPreferences>
        <Outlet />
      </MotionPreferences>
    </React.Suspense>
  );
}

// The platform shell pulls the `@mms/ui` barrel (tables, DatePicker, forms,
// motion) — none of which the public apex entry routes need. Load it only when
// an authenticated console route actually renders the shell.
const PlatformPageShell = React.lazy(() =>
  import("@/platform/features/shell/components/PlatformPageShell").then((m) => ({
    default: m.PlatformPageShell,
  })),
);

const ApexHome = React.lazy(() => import("@/platform/features/auth/components/ApexHome"));
const ApexWorkspaceGate = React.lazy(
  () => import("@/platform/features/auth/components/ApexWorkspaceGate"),
);
const TenantNotFoundPage = React.lazy(() => import("@/platform/features/auth/TenantNotFoundPage"));
const PlatformForgotPassword = React.lazy(
  () => import("@/platform/features/auth/components/PlatformForgotPassword"),
);
const PlatformForcePasswordChange = React.lazy(
  () => import("@/platform/features/auth/components/PlatformForcePasswordChange"),
);
const PlatformLoginPage = React.lazy(() => import("@/platform/features/auth/PlatformLoginPage"));

/**
 * Stable id → lazy page component. Built once at module scope so `React.lazy`
 * is not re-created per render (which would remount the page).
 */
const CONSOLE_PAGES = new Map<string, React.LazyExoticComponent<React.ComponentType>>(
  PLATFORM_CONSOLE_GROUPS.flatMap((group) =>
    group.entries
      .filter((entry) => entry.loader)
      .map(
        (entry) =>
          [
            entry.id,
            React.lazy(entry.loader as () => Promise<{ default: React.ComponentType }>),
          ] as const,
      ),
  ),
);

const apexTenantGate = <ApexWorkspaceGate variant="tenantOnly" showWorkspaceList />;

function renderConsoleEntry(entry: ApexConsoleEntry): React.JSX.Element {
  if (entry.redirectTo) {
    return (
      <Route
        key={entry.id}
        path={entry.path}
        element={<Navigate to={entry.redirectTo} replace />}
      />
    );
  }
  const Page = CONSOLE_PAGES.get(entry.id)!;
  return (
    <Route
      key={entry.id}
      path={entry.path}
      element={
        <React.Suspense fallback={<RouteStatusFallback />}>
          <Page />
        </React.Suspense>
      }
    />
  );
}

function renderConsoleGroup(group: ApexConsoleGroup): React.JSX.Element {
  const pages = <>{group.entries.map(renderConsoleEntry)}</>;
  // Groups are shell-homogeneous today (only `onboard` opts out).
  const useShell = group.entries.some((entry) => entry.shell !== false);
  return (
    <Route
      key={group.permission ?? "authenticated"}
      element={<PlatformBootGate requireAuth requirePermission={group.permission ?? undefined} />}
    >
      <Route element={<ConsoleMotionBoundary />}>
        {useShell ? (
          <Route
            element={
              <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
                <PlatformPageShell width="7xl" />
              </React.Suspense>
            }
          >
            {pages}
          </Route>
        ) : (
          pages
        )}
      </Route>
    </Route>
  );
}

/**
 * Platform apex route tree — public entry routes vs platform-auth-protected admin routes.
 * Dedicated sign-in lives at `/platform/login` (`ROUTES.platformLogin`), dedicated dashboard at `/platform/dashboard`.
 * Protected console routes are derived from `@/platform/routes/apexRouteRegistry`.
 */
export default function ApexRoutes(): React.JSX.Element {
  return (
    <PlatformModulePackBoundary>
      <Routes>
        {/* Entry — no platform session required */}
        <Route
          path={ROUTES.home}
          element={
            <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
              <ApexHome />
            </React.Suspense>
          }
        />
        <Route
          path={ROUTES.login}
          element={
            <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
              <PlatformLoginPage />
            </React.Suspense>
          }
        />
        <Route
          path={ROUTES.platformLogin}
          element={
            <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
              <PlatformLoginPage />
            </React.Suspense>
          }
        />
        <Route
          path={ROUTES.platformForcePasswordChange}
          element={
            <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
              <PlatformForcePasswordChange />
            </React.Suspense>
          }
        />
        <Route
          path={ROUTES.tenantNotFound}
          element={
            <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
              <TenantNotFoundPage />
            </React.Suspense>
          }
        />
        <Route
          path={ROUTES.forgotPassword}
          element={
            <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
              <ApexWorkspaceGate variant="forgotPassword" showWorkspaceList />
            </React.Suspense>
          }
        />
        <Route element={<PlatformFirstRunGate />}>
          <Route
            path={ROUTES.platformForgotPassword}
            element={
              <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
                <PlatformForgotPassword />
              </React.Suspense>
            }
          />
        </Route>
        <Route
          path={ROUTES.twoFactor}
          element={
            <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
              <ApexWorkspaceGate variant="twoFactor" showWorkspaceList={false} />
            </React.Suspense>
          }
        />
        <Route path={`${ROUTES.settings}/*`} element={apexTenantGate} />
        {TENANT_APP_PATHS.map((path) => (
          <Route key={path} path={path} element={apexTenantGate} />
        ))}

        {/* Protected platform console — grouped by required permission (registry SSOT) */}
        {PLATFORM_CONSOLE_GROUPS.map(renderConsoleGroup)}

        <Route path="*" element={<PlatformFallbackRoute />} />
      </Routes>
    </PlatformModulePackBoundary>
  );
}

/**
 * Authenticated console routes read tenant-module strings, which the public
 * entry payload leaves out. Wait for their pack before mounting the route tree;
 * unauthenticated entry routes render immediately from the core pack.
 */
function PlatformModulePackBoundary({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const { platformUser } = usePlatformAuth();
  const [readyUserId, setReadyUserId] = useState<string | null>(null);
  const ready = !platformUser || readyUserId === platformUser.id;

  useEffect(() => {
    if (!platformUser) return;
    let active = true;
    void ensurePlatformEnglishModulePack()
      .catch(() => {
        /* keep the core pack usable if the module chunk fails */
      })
      .finally(() => {
        if (active) setReadyUserId(platformUser.id);
      });
    return () => {
      active = false;
    };
  }, [platformUser]);

  if (!ready) return <RouteStatusFallback fullScreen />;
  return <>{children}</>;
}

export function ApexRoutesWithSuspense(): React.JSX.Element {
  return (
    <PlatformAuthProvider>
      <ApexBootPrefetch />
      <React.Suspense fallback={<RouteStatusFallback fullScreen />}>
        <ApexRoutes />
      </React.Suspense>
    </PlatformAuthProvider>
  );
}
