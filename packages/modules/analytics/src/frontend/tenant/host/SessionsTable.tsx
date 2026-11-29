import React from "react";
import { getAnalyticsHost } from "../host.js";

export function SessionsTable(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().SessionsTable;
  return <C {...props} />;
}

export default SessionsTable;
