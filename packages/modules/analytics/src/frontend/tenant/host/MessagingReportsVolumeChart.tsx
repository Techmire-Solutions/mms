import React from "react";
import { getAnalyticsHost } from "../host.js";

export function MessagingReportsVolumeChart(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().MessagingReportsVolumeChart;
  return <C {...props} />;
}

export default MessagingReportsVolumeChart;
