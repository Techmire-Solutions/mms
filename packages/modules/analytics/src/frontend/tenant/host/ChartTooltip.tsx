import React from "react";
import { getAnalyticsHost } from "../host.js";

export function ChartTooltip(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().ChartTooltip;
  return <C {...props} />;
}

export default ChartTooltip;

export function ChartTooltipRow(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().ChartTooltipRow;
  return <C {...props} />;
}
