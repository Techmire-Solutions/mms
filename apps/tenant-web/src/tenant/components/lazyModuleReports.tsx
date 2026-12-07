import React, { Suspense, lazy, type ComponentType } from "react";

/**
 * Lazy binding surface for the shared Reports tier.
 *
 * The authenticated shell (`TenantModuleHostBridges`) configures every module
 * host with these components, but they are only rendered when a Reports tab is
 * opened. Statically importing them put the analytics report registry, chart
 * runtime and report grids in the shell closure for every page. Each export
 * below keeps the same component contract while loading its chunk on demand.
 */

type LazyProps = Record<string, unknown>;

function reportsFallback(): React.JSX.Element {
  return <div className="h-40 w-full animate-pulse rounded-xl bg-muted/40" aria-hidden="true" />;
}

/**
 * The Reports surface consumes the analytics host (widget registry, chart
 * primitives, report adapters). Load that scope with the report chunk rather
 * than at the shell root, so ordinary module pages never pay for it.
 */
const AnalyticsHostScope = lazy(() =>
  import("@/providers/AnalyticsHostScope").then((m) => ({
    default: m.AnalyticsHostScope,
  })),
);

function defer(
  loader: () => Promise<{ default: ComponentType<LazyProps> }>,
  displayName: string,
): ComponentType<LazyProps> {
  const LazyComponent = lazy(loader);
  const Deferred = (props: LazyProps): React.JSX.Element => (
    <Suspense fallback={reportsFallback()}>
      <AnalyticsHostScope>
        <LazyComponent {...props} />
      </AnalyticsHostScope>
    </Suspense>
  );
  Deferred.displayName = displayName;
  return Deferred;
}

export const KPISummary = defer(
  () =>
    import("@mms/mod-analytics/frontend/tenant/features/components/KPISummary").then((m) => ({
      default: m.default as unknown as ComponentType<LazyProps>,
    })),
  "LazyKPISummary",
);

export const ModuleReports = defer(
  () =>
    import("@mms/mod-analytics/frontend/tenant/features/components/ModuleReports").then((m) => ({
      default: m.default as unknown as ComponentType<LazyProps>,
    })),
  "LazyModuleReports",
);

export const ModuleReportsTier = defer(
  () =>
    import("@mms/mod-analytics/frontend/tenant/features/components/ModuleReportsTier").then(
      (m) => ({ default: m.ModuleReportsTier as unknown as ComponentType<LazyProps> }),
    ),
  "LazyModuleReportsTier",
);

export const ReportChartCard = defer(
  () =>
    import("@mms/ui/app/ReportChartCard").then((m) => ({
      default: m.ReportChartCard as unknown as ComponentType<LazyProps>,
    })),
  "LazyReportChartCard",
);

export const ReportDataGridContainer = defer(
  () =>
    import("@mms/mod-analytics/frontend/tenant/components/ReportDataGridContainer").then((m) => ({
      default: m.ReportDataGridContainer as unknown as ComponentType<LazyProps>,
    })),
  "LazyReportDataGridContainer",
);

export const PinnedWidgets = defer(
  () =>
    import("@mms/mod-analytics/frontend/tenant/features/components/PinnedWidgets").then((m) => ({
      default: m.default as unknown as ComponentType<LazyProps>,
    })),
  "LazyPinnedWidgets",
);
