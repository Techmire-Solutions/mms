import React from "react";
import { getAnalyticsHost } from "../host.js";

export function SessionsTable(props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().SessionsTable;
  // Bound lazily by the app (report-only widget): the boundary keeps the
  // first render local instead of suspending the report shell.
  return (
    <React.Suspense fallback={null}>
      <C {...props} />
    </React.Suspense>
  );
}

export default SessionsTable;
