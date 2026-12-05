import React, { Suspense } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { PlatformAdminPermissionKey } from "@mms/contracts";
import { platformUserCan } from "@mms/contracts";
import { usePlatformAuth } from "@/platform/features/auth/lib/PlatformAuthContext";
import { ROUTES } from "@/lib/config/routes";
import RouteStatusFallback from "@/components/routing/RouteStatusFallback";
import ApexPageNotFound from "@/platform/features/shell/components/ApexPageNotFound";

interface PlatformBootGateProps {
  /** When true, unauthenticated users are redirected to apex home. */
  requireAuth?: boolean;
  requireSuperUser?: boolean;
  /** Grantable capability required (super_user always passes). */
  requirePermission?: PlatformAdminPermissionKey;
}

/**
 * Unified platform session boot gate — replaces duplicate checks in ApexHome.
 */
export default function PlatformBootGate({
  requireAuth = true,
  requireSuperUser = false,
  requirePermission,
}: PlatformBootGateProps): React.JSX.Element {
  const { platformUser, isPlatformAuthenticated, isCheckingPlatformAuth, platformAuthChecked } =
    usePlatformAuth();

  if (!platformAuthChecked || isCheckingPlatformAuth) {
    return <RouteStatusFallback fullScreen />;
  }

  if (requireAuth && !isPlatformAuthenticated) {
    return <Navigate to={ROUTES.platformLogin} replace />;
  }

  if (isPlatformAuthenticated && platformUser?.mustChangePassword) {
    return <Navigate to={ROUTES.platformForcePasswordChange} replace />;
  }

  if (requireSuperUser && platformUser?.role !== "super_user") {
    return <Navigate to={ROUTES.platformDashboard} replace />;
  }

  if (requirePermission && !platformUserCan(platformUser, requirePermission)) {
    return <Navigate to={ROUTES.platformDashboard} replace />;
  }

  return (
    <Suspense fallback={<RouteStatusFallback fullScreen />}>
      <Outlet />
    </Suspense>
  );
}

/** Catch-all: unauthenticated users on unknown URLs return to sign-in. */
export function PlatformFallbackRoute(): React.JSX.Element {
  const location = useLocation();
  const { platformUser, isPlatformAuthenticated, isCheckingPlatformAuth, platformAuthChecked } =
    usePlatformAuth();

  if (!platformAuthChecked || isCheckingPlatformAuth) {
    return <RouteStatusFallback fullScreen />;
  }

  if (!isPlatformAuthenticated) {
    return <Navigate to={ROUTES.home} replace state={{ from: location.pathname }} />;
  }

  if (platformUser?.mustChangePassword) {
    return <Navigate to={ROUTES.platformForcePasswordChange} replace />;
  }

  return <ApexPageNotFound />;
}
