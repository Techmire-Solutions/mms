import { describe, expect, it } from "vitest";
import { bindAnalyticsHost } from "./analyticsHostBindings";
import { getAnalyticsHost } from "@mms/mod-analytics/frontend/tenant/host";

const LAZY = Symbol.for("react.lazy");

/** A `React.lazy` component keeps this marker; a plain component does not. */
const isLazy = (candidate: unknown): boolean =>
  typeof candidate === "object" &&
  candidate !== null &&
  (candidate as { $$typeof?: symbol }).$$typeof === LAZY;

describe("bindAnalyticsHost", () => {
  it("binds every report-tier adapter lazily so the dashboard boot graph stays report-free", () => {
    bindAnalyticsHost();
    const host = getAnalyticsHost();

    for (const name of [
      "AutoGrading",
      "PerformanceAnalytics",
      "UsersCommandMetrics",
      "ActivityLogs",
      "EnrollmentReports",
      "FinancialReports",
      "ObligationsSummary",
    ]) {
      expect(host.reportModuleAdapters[name], name).toBeDefined();
      expect(isLazy(host.reportModuleAdapters[name]), name).toBe(true);
    }

    // Report-only widgets ride the same tier.
    expect(isLazy(host.SessionsTable)).toBe(true);
    expect(isLazy(host.MessagingReportsVolumeChart)).toBe(true);
  });

  it("still binds the dashboard widget registry the Home page renders from", () => {
    bindAnalyticsHost();
    const host = getAnalyticsHost();

    expect(Object.keys(host.dashboardWidgetRegistry).length).toBeGreaterThan(0);
    expect(typeof (host.reportLibs as Record<string, unknown>).useBranding).toBe("function");
  });
});
