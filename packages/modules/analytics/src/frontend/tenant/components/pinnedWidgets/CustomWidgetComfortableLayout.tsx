import React from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { m } from "framer-motion";
import { resolveWidgetTitle } from "../../host/reportLibs";
import { getWidgetSubtitle } from "./customWidgetLayoutHelpers";
import { ComposedDashboardWidget } from "../../host/ComposedDashboardWidget";
import { isComposedWidgetType } from "../../host/dashboardWidgets";
import { Switch } from "@mms/ui";
import { SectionLabel } from "@mms/ui";
import { useReducedMotion } from "@mms/fe-core/tenant";
import { StatusBadge } from "@mms/fe-core/components/StatusBadge";
import { WORK_SURFACE } from "@mms/ui";
import { CARD_STRIPE_BASE, SEMANTIC_BADGE } from "@mms/fe-core/ui/semanticTone";
import { cn } from "@mms/ui";
import { ProgressRing } from "./WidgetProgressRing";
import { COLOR_MAP, type CustomWidget } from "../../lib/pinnedWidgetTypes";
import { CustomWidgetCardLayout } from "./CustomWidgetCardLayout";
import { WidgetOpenOverlay } from "./WidgetOpenOverlay";
import type { ReportCollectionsSnapshot } from "../../lib/useReportCollections";
import type { computeCustomCard } from "../../lib/reportMetadata";
import type { TranslationFunction } from "@mms/fe-core/i18n";

const CustomWidgetChartFallback: React.ComponentType<any> = React.lazy(
  () => import("./CustomWidgetChartFallback"),
);

type AlertScheme = {
  bg: string;
  text: string;
  border: string;
  glow: string;
} | null;

type ComputedCustomCard = ReturnType<typeof computeCustomCard>;

type CustomWidgetComfortableLayoutProps = {
  widget: CustomWidget;
  collections: ReportCollectionsSnapshot;
  resolvedWidgetType: string;
  computedCard: ComputedCustomCard | null;
  formattedValue: string;
  value: number;
  colorHex: string;
  alertScheme: AlertScheme;
  isAlert: boolean;
  isSwitchOn: boolean;
  switchLabel: string;
  isEditMode: boolean;
  hideTitle?: boolean;
  onSwitchToggle: (widget: CustomWidget) => void;
  onMetricClick?: (widget: CustomWidget) => void;
  t: TranslationFunction;
};

export function CustomWidgetComfortableLayout({
  widget,
  collections,
  resolvedWidgetType,
  computedCard,
  formattedValue,
  value,
  colorHex,
  alertScheme,
  isAlert,
  isSwitchOn,
  switchLabel,
  isEditMode,
  hideTitle = false,
  onSwitchToggle,
  onMetricClick,
  t,
}: CustomWidgetComfortableLayoutProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const openLabel = t("reports.widgets.records", { title: resolveWidgetTitle(widget, t) });
  const onOpen = onMetricClick ? () => onMetricClick(widget) : undefined;

  if (resolvedWidgetType === "card") {
    if (!computedCard) return <></>;
    return (
      <CustomWidgetCardLayout
        computedCard={computedCard}
        hideTitle={hideTitle}
        onOpen={onOpen}
        openLabel={openLabel}
      />
    );
  }

  if (isComposedWidgetType(resolvedWidgetType)) {
    return (
      <ComposedDashboardWidget
        type={resolvedWidgetType}
        title={resolveWidgetTitle(widget, t)}
        isEditMode={isEditMode}
      />
    );
  }

  const colorTheme = COLOR_MAP[widget.color || ""] || COLOR_MAP.emerald;
  // Switches and charts have nowhere to go, so only metric cards may look clickable.
  const isMetric = resolvedWidgetType === "kpi" || resolvedWidgetType === "progress";
  const opensRecords = isMetric && Boolean(onOpen);
  const widgetSubtitle = getWidgetSubtitle(widget, resolvedWidgetType, t);

  return (
    <m.div
      layout={!reducedMotion}
      whileHover={opensRecords && !reducedMotion ? { y: -4, scale: 1.015 } : undefined}
      transition={{ type: "spring", stiffness: 350, damping: 25 }}
      className={cn(
        "group relative flex w-full min-w-0 flex-col overflow-hidden p-4 shadow-sm transition-all sm:p-5",
        alertScheme
          ? `rounded-2xl ${alertScheme.bg} ${alertScheme.border} ${alertScheme.glow} border-2`
          : WORK_SURFACE,
        opensRecords && "hover:shadow-surface-lg",
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          CARD_STRIPE_BASE,
          "transition-colors duration-300",
          isAlert ? "bg-destructive/60 group-hover:bg-destructive" : `${colorTheme.bar}/60`,
        )}
      />
      <div
        className={`absolute -end-8 -top-8 w-24 h-24 rounded-full ${colorTheme.glow} transition-all duration-500`}
      />
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5 text-start">
          {!hideTitle ? (
            <SectionLabel tone="foreground" className="block truncate leading-none">
              {resolveWidgetTitle(widget, t)}
            </SectionLabel>
          ) : null}
          <p
            className={cn(
              "text-pretty text-xs font-bold uppercase tracking-wider",
              alertScheme ? "text-foreground" : "text-muted-foreground",
            )}
            title={widgetSubtitle}
          >
            {widgetSubtitle}
          </p>
        </div>

        {isAlert && (
          <StatusBadge
            status="alert"
            size="sm"
            config={{
              alert: {
                label: t("reports.widgets.alertLevel"),
                cls: SEMANTIC_BADGE.destructiveSolid,
              },
            }}
          />
        )}
      </div>

      <div className="flex min-h-18 min-w-0 flex-1 items-center pt-4">
        {resolvedWidgetType === "kpi" && (
          <div className="min-w-0 max-w-full text-start">
            <p
              className={cn(
                "m-0 flex flex-wrap items-baseline gap-1.5 break-all font-mono text-3xl font-black tracking-tight",
                alertScheme ? alertScheme.text : "text-foreground",
              )}
            >
              {formattedValue}
              {opensRecords ? (
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                />
              ) : null}
            </p>
            {opensRecords ? (
              <p
                className={cn(
                  "mt-1 text-pretty text-xs font-bold uppercase tracking-wider",
                  alertScheme ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {t("reports.widgets.clickToViewRecords")}
              </p>
            ) : null}
          </div>
        )}

        {resolvedWidgetType === "progress" && (
          <div className="flex w-full min-w-0 items-center gap-4">
            <div className="min-w-0 flex-1 text-start">
              <p className="m-0 flex items-center gap-1 text-sm font-black text-foreground">
                {t("reports.widgets.progression")}
                {opensRecords ? (
                  <ArrowRight
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                  />
                ) : null}
              </p>
              <p
                className={cn(
                  "mt-1 text-pretty text-xs font-semibold",
                  alertScheme ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {t("reports.widgets.progressionDesc")}
              </p>
            </div>
            <ProgressRing percentage={value} colorHex={colorHex} />
          </div>
        )}

        {resolvedWidgetType === "switch" && (
          <div className="flex w-full min-w-0 items-center justify-between gap-3">
            <div className="min-w-0 text-start">
              <span
                className={`text-base font-black uppercase tracking-wider ${isSwitchOn ? "text-primary" : "text-muted-foreground"}`}
              >
                {switchLabel}
              </span>
              <p
                className={cn(
                  "text-xs font-semibold mt-1",
                  alertScheme ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {t("reports.widgets.clickToToggle")}
              </p>
            </div>

            <Switch
              checked={isSwitchOn}
              onCheckedChange={() => onSwitchToggle(widget)}
              className="h-6 w-11 shrink-0"
              aria-label={switchLabel}
            />
          </div>
        )}

        {resolvedWidgetType === "chart" && (
          <div className="w-full">
            <React.Suspense
              fallback={<div className="w-full h-24 bg-muted/20 animate-pulse rounded-xl" />}
            >
              <CustomWidgetChartFallback widget={widget} collections={collections} />
            </React.Suspense>
          </div>
        )}
      </div>
      {isMetric && onOpen ? <WidgetOpenOverlay label={openLabel} onOpen={onOpen} /> : null}
    </m.div>
  );
}
