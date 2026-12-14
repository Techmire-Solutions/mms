type DashboardGridMode = "comfortable" | "compact";

/**
 * Comfortable mode uses a wrapping flex layout sized by each widget's intrinsic
 * basis, so columns adapt to the container's actual width (accounting for
 * sidebar/padding) and rows never leave trailing blank columns.
 */
export const DASHBOARD_WIDGETS_GRID_CLASS: Record<DashboardGridMode, string> = {
  comfortable: "flex flex-wrap items-stretch gap-4 pt-1",
  compact: "flex flex-wrap gap-2.5 pt-1",
};

interface DashboardWidgetSpanInput {
  widgetType?: string;
  isComposed: boolean;
  gridMode: DashboardGridMode;
  hasOverdueObligations: boolean;
}

export function getDashboardWidgetSpanClass({
  widgetType,
  isComposed,
  gridMode,
  hasOverdueObligations,
}: DashboardWidgetSpanInput): string {
  if (gridMode === "compact") return "";
  if (widgetType === "overdue-obligations" && hasOverdueObligations) {
    return "basis-full min-w-0 flex flex-col [&>*]:flex-1";
  }
  if (isComposed || widgetType === "overdue-obligations") {
    return "flex-[2_1_460px] min-w-0 flex flex-col [&>*]:flex-1";
  }
  return "flex-[1_1_220px] min-w-0 flex flex-col [&>*]:flex-1";
}
