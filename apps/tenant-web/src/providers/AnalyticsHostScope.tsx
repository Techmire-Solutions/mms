import React, { useEffect } from "react";
import { ensureDashboardEnglishModulePack } from "@mms/fe-core/i18n";
import { AnalyticsHostBridge } from "@/providers/AnalyticsHostProvider";

/**
 * Mounts the analytics host only where it is actually consumed — the Home
 * dashboard and Reports tiers — instead of at the authenticated shell root.
 *
 * `bindAnalyticsHost` binds the dashboard widget registry, report adapters,
 * chart primitives and the full collection surface; keeping it in the shell
 * pulled the Recharts runtime and the report/tier graph into every page. The
 * binding is idempotent, so Home and a Reports tab can both mount this scope.
 */
export function AnalyticsHostScope({ children }: { children: React.ReactNode }): React.JSX.Element {
  useEffect(() => {
    void ensureDashboardEnglishModulePack().catch(() => undefined);
  }, []);
  return <AnalyticsHostBridge>{children}</AnalyticsHostBridge>;
}

export default AnalyticsHostScope;
