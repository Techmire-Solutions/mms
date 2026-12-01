import React from "react";
import { getAnalyticsHost } from "../host.js";

export function ChartTooltipRow(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().ChartTooltipRow;
  return <C {...props} />;
}

export default ChartTooltipRow;
