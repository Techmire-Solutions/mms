import React from "react";
import { getAnalyticsHost } from "../host.js";

export function CustomWidgetRenderer(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().reportLibs?.["CustomWidgetRenderer"] as
    React.ComponentType<Record<string, unknown>> | undefined;
  if (!C) return <></>;
  return <C {...props} />;
}

export default CustomWidgetRenderer;
