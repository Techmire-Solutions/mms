import React from "react";
import { getAnalyticsHost } from "../host.js";

export function MessagingReportsVolumeChart(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().MessagingReportsVolumeChart;
  // Bound lazily by the app (report-only chart): the boundary keeps the
  // first render local instead of suspending the report shell.
  return (
    <React.Suspense fallback={null}>
      <C {...props} />
    </React.Suspense>
  );
}

export default MessagingReportsVolumeChart;
