import React, { useMemo } from "react";
import { Building2, Globe, Ban, Lock, PlusCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { m } from "framer-motion";
import { useTranslation } from "@mms/fe-core/i18n";
import { useReducedMotion } from "@mms/ui/app/useReducedMotion";
import { usePlatformPermissions } from "@/platform/hooks/usePlatformPermissions";
import { usePlatformWorkspaceMetrics } from "@/platform/features/workspaces/hooks/usePlatformWorkspaceMetrics";
import { usePlatformActivityTrend } from "@/platform/features/system/hooks/usePlatformTelemetry";
import { ModuleCommandMetricsGrid } from "@mms/fe-core/components/ModuleCommandMetricsGrid";
import { Button, EmptyState, ErrorState, StatsSkeleton } from "@mms/ui";
import { containerVariantsConsole, itemVariants } from "@/lib/motion";
import { PlatformDashboardBanner } from "@/platform/features/dashboard/components/PlatformDashboardBanner";
import { PlatformDashboardTelemetry } from "@/platform/features/dashboard/components/PlatformDashboardTelemetry";
// Recharts (~161 KiB gzip) is deferred until after the KPI/admin banner paints.
// The charts only render once workspace metrics are ready, so a lazy boundary
// costs no layout shift and keeps the landing page's blocking JS small.
const PlatformDashboardCharts = React.lazy(() =>
  import("@/platform/features/dashboard/components/PlatformDashboardCharts").then((m) => ({
    default: m.PlatformDashboardCharts,
  })),
);
import { PlatformDashboardQuickActions } from "@/platform/features/dashboard/components/PlatformDashboardQuickActions";
import { PlatformDashboardFleet } from "@/platform/features/dashboard/components/PlatformDashboardFleet";
import { ROUTES } from "@/lib/config/routes";

export function PlatformDashboard(): React.JSX.Element {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const { platformUser, isSuperUser, canWorkspaces, canOnboard, canSystem, canAdmins } =
    usePlatformPermissions();
  const {
    data: metrics,
    isLoading: metricsLoading,
    isError: metricsError,
    refetch,
  } = usePlatformWorkspaceMetrics();
  const { data: activityTrend } = usePlatformActivityTrend();

  const totalWorkspaces = metrics?.total ?? 0;
  const activeWorkspaces = metrics?.active ?? 0;
  const disabledWorkspaces = metrics?.inactive ?? 0;
  const metricsReady = !metricsLoading && !metricsError && metrics !== undefined;

  const sparkline = useMemo(() => (activityTrend ?? []).map((d) => d.ops ?? 0), [activityTrend]);
  const trendDelta = useMemo(() => {
    if (sparkline.length < 2) return undefined;
    const prev = sparkline[sparkline.length - 2] ?? 0;
    const last = sparkline[sparkline.length - 1] ?? 0;
    if (prev === 0) return last > 0 ? 100 : 0;
    return Math.round(((last - prev) / prev) * 100);
  }, [sparkline]);

  return (
    <m.div
      variants={reducedMotion ? undefined : containerVariantsConsole}
      initial={reducedMotion ? false : "hidden"}
      animate="visible"
      className="space-y-8 text-start"
    >
      <PlatformDashboardBanner
        platformUser={platformUser}
        isSuperUser={isSuperUser}
        canWorkspaces={canWorkspaces}
      />

      <m.div variants={reducedMotion ? undefined : itemVariants}>
        {!canWorkspaces ? (
          // Authenticated but missing the workspaces grant: a perpetual skeleton
          // would imply data is loading; show a definitive no-access state instead.
          <EmptyState
            icon={Lock}
            title={t("platform.noAccessTitle")}
            description={t("platform.noAccessHint")}
          />
        ) : metricsError ? (
          <ErrorState
            title={t("platform.loadFailed")}
            description={t("platform.loadFailedHint")}
            onRetry={() => void refetch()}
          />
        ) : metricsReady && totalWorkspaces === 0 && canOnboard ? (
          <EmptyState
            icon={Building2}
            title={t("apex.noMadrasasYet")}
            description={t("platform.superConsoleDesc")}
            action={
              <Button asChild className="min-h-11 rounded-xl font-bold px-5 cursor-pointer">
                <Link to={ROUTES.onboarding}>
                  <PlusCircle className="w-4 h-4 me-1.5" aria-hidden />
                  {t("auth.createMadrasa")}
                </Link>
              </Button>
            }
          />
        ) : metricsReady ? (
          <ModuleCommandMetricsGrid
            items={[
              {
                icon: Building2,
                label: t("platform.manageMadrasas"),
                value: totalWorkspaces,
                accent: "primary",
                sparklineData: sparkline.length > 1 ? sparkline : undefined,
                trend: trendDelta,
                trendLabel: t("platform.vsPriorPeriod"),
              },
              {
                icon: Globe,
                label: t("platform.workspaceActive"),
                value: activeWorkspaces,
                accent: "success",
              },
              {
                icon: Ban,
                label: t("platform.workspaceInactive"),
                value: disabledWorkspaces,
                accent: "destructive",
              },
            ]}
          />
        ) : (
          <div role="status" aria-live="polite">
            <span className="sr-only">{t("common.loading")}</span>
            <StatsSkeleton count={3} />
          </div>
        )}
      </m.div>

      {metricsReady && totalWorkspaces > 0 ? (
        <m.div variants={reducedMotion ? undefined : itemVariants}>
          <PlatformDashboardFleet />
        </m.div>
      ) : null}

      {metricsReady && totalWorkspaces > 0 ? (
        <m.div
          variants={reducedMotion ? undefined : itemVariants}
          className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start"
        >
          <div className="lg:col-span-2 space-y-6">
            <React.Suspense
              fallback={
                <div
                  data-testid="dashboard-charts-fallback"
                  className="h-80 w-full animate-pulse rounded-xl bg-muted/40"
                  aria-hidden="true"
                />
              }
            >
              <PlatformDashboardCharts
                activeWorkspaces={activeWorkspaces}
                disabledWorkspaces={disabledWorkspaces}
              />
            </React.Suspense>
          </div>
          <PlatformDashboardQuickActions
            canWorkspaces={canWorkspaces}
            canSystem={canSystem}
            canAdmins={canAdmins}
          />
        </m.div>
      ) : null}

      <m.div variants={reducedMotion ? undefined : itemVariants}>
        <PlatformDashboardTelemetry />
      </m.div>
    </m.div>
  );
}
