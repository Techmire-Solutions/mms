import React from "react";
import { getAnalyticsHost } from "../host.js";

export function DashboardWidgetsView(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().reportLibs?.["DashboardWidgets"] as
    React.ComponentType<Record<string, unknown>> | undefined;
  if (!C) return <></>;
  return <C {...props} />;
}

export default DashboardWidgetsView;
