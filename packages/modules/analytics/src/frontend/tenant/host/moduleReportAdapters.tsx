import React from "react";
import { getAnalyticsHost } from "../host.js";

export function adapter(name: string, props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().reportModuleAdapters?.[name];
  if (!C) return <pre data-testid="adapter-fallback">{JSON.stringify(props)}</pre>;
  // The app binds each adapter lazily: its report graph (grids, exports, charts)
  // is report-tier code that must not sit on the dashboard's boot path. The
  // boundary here keeps that first render local to the report body instead of
  // suspending the whole route shell.
  return (
    <React.Suspense fallback={null}>
      <C {...props} />
    </React.Suspense>
  );
}

export const ActivityLogs = (props: Record<string, unknown>) => adapter("ActivityLogs", props);
export const AutoGrading = (props: Record<string, unknown>) => adapter("AutoGrading", props);
export const EnrollmentReports = (props: Record<string, unknown>) =>
  adapter("EnrollmentReports", props);
export const FinancialReports = (props: Record<string, unknown>) =>
  adapter("FinancialReports", props);
export const ObligationsSummary = (props: Record<string, unknown>) =>
  adapter("ObligationsSummary", props);
export const PerformanceAnalytics = (props: Record<string, unknown>) =>
  adapter("PerformanceAnalytics", props);
export const UsersCommandMetrics = (props: Record<string, unknown>) =>
  adapter("UsersCommandMetrics", props);
