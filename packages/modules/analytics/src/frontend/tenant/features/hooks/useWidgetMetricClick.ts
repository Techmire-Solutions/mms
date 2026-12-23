import { useState } from "react";
import { useOpenWidgetRecords } from "../../host/reportLibs";
import type { CustomWidget } from "../../lib/pinnedWidgetTypes";

/**
 * Click target shared by every live widget surface (Home and module Reports):
 * the owning module's Work directory when it can show the counted records,
 * otherwise the drill-down drawer over the loaded rows.
 */
export function useWidgetMetricClick() {
  const openRecords = useOpenWidgetRecords();
  const [drilldownWidget, setDrilldownWidget] = useState<CustomWidget | null>(null);

  const handleMetricClick = (widget: CustomWidget): void => {
    if (openRecords?.(widget)) return;
    setDrilldownWidget(widget);
  };

  return {
    drilldownWidget,
    closeDrilldown: () => setDrilldownWidget(null),
    handleMetricClick,
  };
}
