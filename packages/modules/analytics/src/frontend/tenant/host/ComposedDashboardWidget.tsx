import React from "react";
import { getAnalyticsHost } from "../host.js";

export function ComposedDashboardWidget(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().dashboardWidgetRegistry?.ComposedDashboardWidget as
    React.ComponentType<Record<string, unknown>> | undefined;
  if (!C) return <></>;
  return <C {...props} />;
}

export default ComposedDashboardWidget;
