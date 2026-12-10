import React, { Suspense } from "react";
import { getAnalyticsHost } from "../host.js";

function AwaitReportBindings(): null {
  const ensure = getAnalyticsHost().ensureReportBindings;
  if (ensure) React.use(ensure());
  return null;
}

/**
 * Holds a report-only surface back until the app has installed the report-tier
 * bindings (module collection hooks, widget registry, chart primitives, report
 * libs). The first render after the promise resolves already sees the full host,
 * so the shims never read an empty registry.
 */
export function ReportTierGate({
  children,
  fallback = null,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Suspense fallback={fallback}>
      <AwaitReportBindings />
      {children}
    </Suspense>
  );
}

export default ReportTierGate;
