import React, { Suspense, useEffect } from "react";
import { ensureDashboardEnglishModulePack } from "@mms/fe-core/i18n";
import { AnalyticsHostBridge } from "@/providers/AnalyticsHostProvider";
import { ensureAnalyticsReportBindings } from "@/providers/analyticsHostBindings";

/** Module-level so the install runs once and `use()` sees a stable promise. */
const reportBindingsReady = ensureAnalyticsReportBindings();

function AwaitReportBindings(): null {
  React.use(reportBindingsReady);
  return null;
}

/**
 * Host scope for the Reports tier: installs the report bindings (module
 * collection hooks, widget registry, chart primitives, report libs) before the
 * report components render, then mounts the analytics host bridge.
 *
 * Home uses the core `AnalyticsHostScope` instead — the two differ only in the
 * bindings they guarantee, so the report graph never lands on the dashboard
 * boot path.
 */
export function ReportAnalyticsHostScope({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  useEffect(() => {
    void ensureDashboardEnglishModulePack().catch(() => undefined);
  }, []);
  return (
    <Suspense fallback={null}>
      <AwaitReportBindings />
      <AnalyticsHostBridge>{children}</AnalyticsHostBridge>
    </Suspense>
  );
}

export default ReportAnalyticsHostScope;
