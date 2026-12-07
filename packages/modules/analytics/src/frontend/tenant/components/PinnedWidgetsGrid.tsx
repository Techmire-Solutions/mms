import type React from "react";
import { LayoutDashboard, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { m } from "framer-motion";
import type { AppTranslationKey } from "@mms/contracts";
import { Button } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { SectionLabel } from "@mms/ui";
import { resolveWidgetTitle } from "../host/reportLibs";
import type { ReportCollectionsSnapshot } from "../lib/useReportCollections";
import type { CustomWidget } from "../lib/pinnedWidgetTypes";
import { METADATA_FIELDS, getCollectionLabel } from "../lib/reportMetadata";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { WORK_SURFACE } from "@mms/ui";
import { cn } from "@mms/ui";

const WIDGET_TYPE_LABEL_KEYS: Partial<
  Record<NonNullable<CustomWidget["widgetType"]>, AppTranslationKey>
> = {
  kpi: "reports.widgets.builder.typeKpi",
  card: "reports.widgets.builder.typeCard",
  progress: "reports.widgets.builder.typeProgress",
  switch: "reports.widgets.builder.typeSwitch",
  "sessions-list": "reports.widgets.builder.typeSessionsList",
  "attendance-summary": "reports.widgets.builder.typeAttendanceSummary",
  "attendance-rate": "reports.widgets.builder.typeAttendanceRate",
  "fee-summary": "reports.widgets.builder.typeFeeSummary",
  "outstanding-list": "reports.widgets.builder.typeOutstandingList",
  "overdue-obligations": "reports.widgets.builder.typeOverdueObligations",
  "enrollment-trends": "reports.widgets.builder.typeEnrollmentTrends",
  "revenue-expenses": "reports.widgets.builder.typeRevenueExpenses",
  "hasanat-distribution": "reports.widgets.builder.typeHasanatDistribution",
};

interface PinnedWidgetsGridProps {
  filteredWidgets: CustomWidget[];
  collections: ReportCollectionsSnapshot;
  onTogglePin: (id: string) => void;
  onEditClick: (widget: CustomWidget) => void;
  onDeleteWidget: (id: string) => void;
  onRestoreDefaults?: () => void;
  hasMissingDefaults?: boolean;
  onSwitchToggle: (widget: CustomWidget) => void;
  t: TranslationFunction;
  renderWidget: (widget: CustomWidget, collections: ReportCollectionsSnapshot) => React.ReactNode;
}

export function PinnedWidgetsGrid({
  filteredWidgets,
  collections,
  onTogglePin,
  onEditClick,
  onDeleteWidget,
  onRestoreDefaults,
  hasMissingDefaults = false,
  onSwitchToggle: _onSwitchToggle,
  renderWidget,
  t,
}: PinnedWidgetsGridProps): React.JSX.Element {
  if (filteredWidgets.length === 0) {
    return (
      <EmptyState
        title={t("reports.widgets.emptyTitle")}
        description={t("reports.widgets.emptyDescription")}
        icon={LayoutDashboard}
        variant="dashed"
        className="border-border/50 bg-card/10"
        action={
          hasMissingDefaults && onRestoreDefaults ? (
            <Button type="button" variant="capsOutline" size="caps" onClick={onRestoreDefaults}>
              Restore Default Widgets
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {filteredWidgets.map((widget: any) => {
        const typeLabelKey =
          WIDGET_TYPE_LABEL_KEYS[
            (widget.widgetType || "kpi") as keyof typeof WIDGET_TYPE_LABEL_KEYS
          ];
        return (
          <m.div
            key={widget.id}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className={cn(
              WORK_SURFACE,
              "min-w-0 overflow-hidden p-5 space-y-4 relative group text-start font-sans",
            )}
          >
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-0.5">
                <span
                  className="block truncate text-xs font-black uppercase leading-none tracking-widest text-foreground"
                  title={resolveWidgetTitle(widget, t)}
                >
                  {resolveWidgetTitle(widget, t)}
                </span>
                <SectionLabel
                  as="p"
                  weight="bold"
                  tracking="wider"
                  className="text-pretty"
                  title={`${typeLabelKey ? t(typeLabelKey) : widget.widgetType || "kpi"} • ${getCollectionLabel(
                    widget.collection,
                    METADATA_FIELDS[widget.collection as keyof typeof METADATA_FIELDS]?.name ||
                      widget.collection.replace("_", " "),
                    t,
                  )}`}
                >
                  {typeLabelKey ? t(typeLabelKey) : widget.widgetType || "kpi"} •{" "}
                  {getCollectionLabel(
                    widget.collection,
                    METADATA_FIELDS[widget.collection as keyof typeof METADATA_FIELDS]?.name ||
                      widget.collection.replace("_", " "),
                    t,
                  )}
                </SectionLabel>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => onTogglePin(widget.id)}
                  className={`rounded-lg border shadow-none ${
                    widget.isPinnedToDashboard
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                  title={
                    widget.isPinnedToDashboard
                      ? t("reports.widgets.pinnedToDashboard")
                      : t("reports.widgets.pinToDashboard")
                  }
                >
                  {widget.isPinnedToDashboard ? (
                    <PinOff className="w-3.5 h-3.5" />
                  ) : (
                    <Pin className="w-3.5 h-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => onEditClick(widget)}
                  className="rounded-lg border border-border text-muted-foreground hover:text-primary hover:bg-primary/10 shadow-none"
                  title={t("reports.widgets.editWidget")}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => onDeleteWidget(widget.id)}
                  className="rounded-lg border border-border text-muted-foreground hover:text-destructive hover:bg-destructive/10 shadow-none"
                  title={t("reports.widgets.deleteWidget")}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <ErrorBoundary>{renderWidget(widget, collections)}</ErrorBoundary>
          </m.div>
        );
      })}
    </div>
  );
}
