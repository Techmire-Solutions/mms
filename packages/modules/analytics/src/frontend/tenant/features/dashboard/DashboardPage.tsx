import React from "react";
import { m, AnimatePresence } from "framer-motion";
import { Settings, Printer } from "lucide-react";
import { StatisticsGrid } from "./components/StatisticsGrid";
import { ReportTierGate } from "../../host/ReportTierGate";
import { DashboardMetricsAlert } from "./components/DashboardMetricsAlert";
import { WelcomeBanner } from "./components/WelcomeBanner";
import { SetupIncompleteCallout } from "./components/SetupIncompleteCallout";
import { DashboardWidgets } from "../../host/reportLibs";
import { LazyDeferredView } from "@mms/ui/app/LazyDeferredView";
import { DeferredAfterPaint } from "@mms/ui/app/DeferredAfterPaint";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { ModulePageShell } from "@mms/fe-core/components/ModulePageShell";
import { Button } from "@mms/ui";
import { DashboardInsightsToggle } from "./components/DashboardInsightsToggle";
import { useDashboardPageController } from "./hooks/useDashboardPageController";
import { useDashboardSnapshotPrintState } from "./hooks/useDashboardSnapshotPrintState";
import { useBranding } from "../../host/collections";
import { useMediaQuery } from "@mms/fe-core/hooks/useMediaQuery";
import { useReducedMotion } from "@mms/fe-core/tenant";
import { MEDIA_LG_UP } from "@mms/fe-core/tenant";
import { splitDashboardWidgets } from "@mms/mod-analytics/frontend/tenant/lib/dashboardWidgetLayout";
import { selectAggregateWidgets } from "../../lib/dashboardCollections";

// Report-tier sections. They need the report bindings (module collection hooks,
// widget registry) and are below the fold, so they load on demand instead of
// joining the dashboard's first paint.
const DashboardRolePanel = React.lazy(() => import("./components/DashboardRolePanel"));
const DashboardCustomizePanel = React.lazy(() => import("./components/DashboardCustomizePanel"));

/**
 * Scroll trigger for the widget tier.
 *
 * Mounting that tier runs `ReportTierGate` → `ensureReportBindings`, which pulls
 * the analytics report graph (14 module collection namespaces, widget registry,
 * widget builder): the single largest chunk of the Home boot payload.
 *
 * The previous `rootMargin="0px" threshold={0.2}` fired while the placeholder
 * only grazed the fold — on a 412×823 phone it started at y≈776, so 47 px of the
 * 280 px slot was visible and the tier mounted (and fetched) before LCP. Inseting
 * the bottom of the viewport by 25% means the tier waits until the reader has
 * actually scrolled it into view; `0.05` keeps a small sliver sufficient once
 * they have.
 */
const WIDGET_TIER_OBSERVER = { rootMargin: "0px 0px -25% 0px", threshold: 0.05 } as const;

/**
 * Height the pinned-widget tier occupies once it mounts.
 *
 * `LazyDeferredView` reserves this while the tier is not yet visible, and the
 * measured desktop panel row is ~564 px against the 280 px it used to reserve —
 * a 284 px swap that pushed the footer down (0.033 of the desktop CLS,
 * `perf/BASELINE.md` round 33/34). Measured at 1280x900 with the production widget
 * set; keep it in step with the tier rather than guessing low, because an
 * under-reservation is exactly the shift this prevents (modern-web-guidance,
 * `skeleton` §3: reserve the height the content will take).
 */
const WIDGET_TIER_MIN_HEIGHT = 564;

export function DashboardPage() {
  const {
    t,
    can,
    dashboardRole,
    canCustomize,
    isEditMode,
    setIsEditMode,
    customWidgets,
    disabledCardIds,
    lowAttendanceThreshold,
    urgentAttendanceThreshold,
    handleUpdateThreshold,
    handleReorderWidgets,
    toggleCardVisibility,
    handleResetCards,
    isLoading,
    isWidgetBuilderOpen,
    editingWidget,
    widgetBuilderType,
    closeBuilder,
    handleSaveWidget,
    handleEditWidget,
    handleEditCustomCard,
    handleDeleteWidget,
    handleUnpinWidget,
    toggleWidgetPin,
    openWidgetBuilder,
    activeCustomCardIds,
    dashboardMetricCards,
    selectedDashboardCardCount,
    visibleDashboardMetricCards,
    visiblePinnedWidgets,
    pinnedDashboardWidgetCount,
    notifications,
    activeSessionsCount,
    studentMetricsActive,
    hasOverdueObligations,
    isConfigReady,
    summaryError,
    retrySummary,
  } = useDashboardPageController();

  const branding = useBranding();
  const isAdmin = can("settings.branding.write");
  const isDesktop = useMediaQuery(MEDIA_LG_UP);
  const reducedMotion = useReducedMotion();
  const { showAllMetrics, showInsights, setShowAllMetrics, setShowInsights, printSnapshot } =
    useDashboardSnapshotPrintState();
  const mobileMetricLimit = 4;
  const { primary: primaryWidgets, secondary: secondaryWidgets } = React.useMemo(
    () => splitDashboardWidgets(visiblePinnedWidgets),
    [visiblePinnedWidgets],
  );
  // One canonical aggregate list shared by every surface, so the content-keyed
  // `/aggregates` queries dedupe instead of firing once per widget group.
  // Wait for `isConfigReady` so we never fetch aggregates for first-paint
  // placeholder widgets only to abort them via `setOptions` when server widgets arrive.
  const aggregateWidgets = React.useMemo(
    () => (isConfigReady ? selectAggregateWidgets(customWidgets) : []),
    [isConfigReady, customWidgets],
  );
  const metricCards = React.useMemo(
    () =>
      isDesktop || showAllMetrics
        ? visibleDashboardMetricCards
        : visibleDashboardMetricCards.slice(0, mobileMetricLimit),
    [isDesktop, showAllMetrics, visibleDashboardMetricCards],
  );

  return (
    <ModulePageShell
      seoTitle={`MMS - ${t("dashboard.title")}`}
      seoDescription={t("dashboard.metaDescription")}
    >
      <WelcomeBanner
        dashboardRole={dashboardRole}
        activeSessionsCount={activeSessionsCount}
        activeStudentCount={studentMetricsActive}
        actions={
          <>
            <Button
              onClick={printSnapshot}
              variant="capsOutline"
              size="caps"
              className="flex items-center justify-center px-4 py-2 transition-all duration-300 cursor-pointer"
              title={t("dashboard.printSnapshot")}
            >
              <Printer className="w-4 h-4" />
              {t("dashboard.printSnapshot")}
            </Button>
            {canCustomize && (
              <Button
                onClick={() => setIsEditMode(!isEditMode)}
                disabled={!isConfigReady}
                // Customization mutates the stored configuration document; it opens
                // only after both documents loaded, so a save can never be built
                // from the defaults.
                title={isConfigReady ? undefined : t("common.loading")}
                aria-expanded={isEditMode}
                // Only reference the panel while it is mounted.
                aria-controls={isEditMode ? "dashboard-customize-panel" : undefined}
                variant={isEditMode ? "capsPrimary" : "capsOutline"}
                size="caps"
                className={`flex items-center justify-center px-4 py-2 transition-all duration-300 cursor-pointer ${
                  isEditMode ? "shadow-md shadow-primary/20" : ""
                }`}
              >
                <Settings className="w-4 h-4" />
                {isEditMode ? t("dashboard.exitCustomization") : t("dashboard.customizeCards")}
              </Button>
            )}
          </>
        }
      />

      <SetupIncompleteCallout branding={branding} isAdmin={isAdmin} />

      <AnimatePresence>
        {canCustomize && isEditMode && isConfigReady && (
          <m.div
            initial={reducedMotion ? false : { opacity: 0, height: 0, y: -20 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, height: 0, y: -20 }}
            transition={reducedMotion ? { duration: 0 } : undefined}
            className="overflow-hidden mb-2 print:hidden"
          >
            <React.Suspense fallback={null}>
              <DashboardCustomizePanel
                can={can}
                customWidgets={customWidgets}
                disabledCardIds={disabledCardIds}
                lowAttendanceThreshold={lowAttendanceThreshold}
                urgentAttendanceThreshold={urgentAttendanceThreshold}
                onUpdateThreshold={handleUpdateThreshold}
                toggleCardVisibility={toggleCardVisibility}
                dashboardMetricCards={dashboardMetricCards}
                selectedDashboardCardCount={selectedDashboardCardCount}
                pinnedDashboardWidgetCount={pinnedDashboardWidgetCount}
                isWidgetBuilderOpen={isWidgetBuilderOpen}
                editingWidget={editingWidget}
                widgetBuilderType={widgetBuilderType}
                onCloseBuilder={closeBuilder}
                onSaveWidget={handleSaveWidget}
                onEditWidget={handleEditWidget}
                onDeleteWidget={handleDeleteWidget}
                onToggleWidgetPin={toggleWidgetPin}
                onOpenWidgetBuilder={openWidgetBuilder}
                onReorderWidgets={handleReorderWidgets}
                onDone={() => setIsEditMode(false)}
              />
            </React.Suspense>
          </m.div>
        )}
      </AnimatePresence>

      <DeferredAfterPaint
        fallback={
          <DashboardFirstPaintPlaceholder
            reserveMoreRow={!isDesktop && visibleDashboardMetricCards.length > mobileMetricLimit}
          />
        }
      >
        {/* First-commit paint: the metric cards are above the fold, so they render
            without an opacity entrance. A `m.div` wrapper starting at opacity 0 hid
            them (and the LCP candidate) until the animation ran. */}
        <div key={`metric-cards-${dashboardRole}`}>
          {summaryError ? (
            <DashboardMetricsAlert
              message={t("dashboard.metricsUnavailable")}
              retryLabel={t("common.retry")}
              onRetry={retrySummary}
            />
          ) : null}
          <ErrorBoundary>
            <StatisticsGrid
              statItems={metricCards}
              customCardIds={activeCustomCardIds}
              onDeleteCustomCard={handleDeleteWidget}
              onEditCustomCard={handleEditCustomCard}
              isEditMode={isEditMode}
              onAddCardClick={isEditMode ? () => openWidgetBuilder("card", null) : undefined}
              isLoading={isLoading}
              // Restoring the default cards is a write: viewers must not see an
              // action that would silently do nothing.
              onResetCards={canCustomize ? handleResetCards : undefined}
            />
          </ErrorBoundary>
          {!isDesktop && visibleDashboardMetricCards.length > mobileMetricLimit ? (
            <div className="mt-3 flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 rounded-xl text-xs"
                aria-expanded={showAllMetrics}
                onClick={() => setShowAllMetrics((current: any) => !current)}
              >
                {showAllMetrics
                  ? t("dashboard.showFewerMetrics")
                  : t("dashboard.showAllMetrics", {
                      count: visibleDashboardMetricCards.length,
                    })}
              </Button>
            </div>
          ) : null}
        </div>

        {/* Second stage: the widget tiers and the role panel cost more than the
            metric grid, so they mount a task later again rather than sharing the
            grid's commit. Each stage keeps every main-thread task short, which is
            what TBT (and the simulated LCP) actually measure. */}
        <DeferredAfterPaint>
          <ErrorBoundary>
            <LazyDeferredView minHeight={WIDGET_TIER_MIN_HEIGHT} {...WIDGET_TIER_OBSERVER}>
              <ReportTierGate fallback={<div style={{ minHeight: 280 }} aria-hidden="true" />}>
                <DashboardWidgets
                  widgets={primaryWidgets}
                  aggregateWidgets={aggregateWidgets}
                  onUnpin={handleUnpinWidget}
                  isEditMode={isEditMode}
                  onEditWidget={handleEditWidget}
                  onDeleteWidget={handleDeleteWidget}
                  showHeader={primaryWidgets.length > 0}
                  hasOverdueObligations={hasOverdueObligations}
                />
              </ReportTierGate>
            </LazyDeferredView>
            {secondaryWidgets.length > 0 ? (
              // Desktop used to expand every secondary insight by default, which made
              // the dashboard 3,650 px tall with four empty analytics panels. The
              // disclosure is now the same on every viewport (2026-10-31 review, UX-08).
              <div className="mt-4 space-y-3">
                <DashboardInsightsToggle
                  widgets={secondaryWidgets}
                  showInsights={showInsights}
                  onToggle={() => setShowInsights((current: any) => !current)}
                  t={t}
                />
                {showInsights ? (
                  <LazyDeferredView minHeight={WIDGET_TIER_MIN_HEIGHT} {...WIDGET_TIER_OBSERVER}>
                    <ReportTierGate
                      fallback={<div style={{ minHeight: 280 }} aria-hidden="true" />}
                    >
                      <DashboardWidgets
                        widgets={secondaryWidgets}
                        aggregateWidgets={aggregateWidgets}
                        onUnpin={handleUnpinWidget}
                        isEditMode={isEditMode}
                        onEditWidget={handleEditWidget}
                        onDeleteWidget={handleDeleteWidget}
                        showHeader={false}
                      />
                    </ReportTierGate>
                  </LazyDeferredView>
                ) : null}
              </div>
            ) : null}
          </ErrorBoundary>

          {/* Third stage: the role panel pulls its own lazily imported chunk. */}
          <DeferredAfterPaint>
            <AnimatePresence mode="wait">
              <m.div
                key={`body-${dashboardRole}`}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0 }}
                transition={reducedMotion ? { duration: 0 } : { duration: 0.3 }}
              >
                <ErrorBoundary>
                  <React.Suspense fallback={null}>
                    <DashboardRolePanel
                      dashboardRole={dashboardRole}
                      notifications={notifications}
                    />
                  </React.Suspense>
                </ErrorBoundary>
              </m.div>
            </AnimatePresence>
          </DeferredAfterPaint>
        </DeferredAfterPaint>
      </DeferredAfterPaint>
    </ModulePageShell>
  );
}

/**
 * Occupies the exact slot the deferred dashboard body fills, so the swap cannot
 * shift anything the reader can see (CLS) while the heavy render runs in its own
 * task after the first paint.
 *
 * Height parities are deliberate: the skeleton cards use the shared
 * `StatisticsGrid` loading state, and the "show all metrics" row keeps the same
 * 44px control height (`min-h-11`) the real button uses.
 */
function DashboardFirstPaintPlaceholder({
  reserveMoreRow,
}: {
  reserveMoreRow: boolean;
}): React.JSX.Element {
  return (
    <div aria-hidden="true">
      <StatisticsGrid statItems={[]} isLoading />
      {reserveMoreRow ? <div className="mt-3 h-11" /> : null}
    </div>
  );
}

export default DashboardPage;
