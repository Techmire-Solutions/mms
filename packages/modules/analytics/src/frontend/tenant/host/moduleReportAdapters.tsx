import React from "react";
import { getAnalyticsHost } from "../host.js";

export function adapter(name: string, props: Record<string, unknown>): React.JSX.Element {
  const C = getAnalyticsHost().reportModuleAdapters?.[name];
  if (!C) return <pre data-testid="adapter-fallback">{JSON.stringify(props)}</pre>;
  return <C {...props} />;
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
