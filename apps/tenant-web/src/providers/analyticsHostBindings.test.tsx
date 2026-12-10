import { describe, expect, it } from "vitest";
import { bindAnalyticsHost, ensureAnalyticsReportBindings } from "./analyticsHostBindings";
import { getAnalyticsHost } from "@mms/mod-analytics/frontend/tenant/host";

const LAZY = Symbol.for("react.lazy");

/** A `React.lazy` component keeps this marker; a plain component does not. */
const isLazy = (candidate: unknown): boolean =>
  typeof candidate === "object" &&
  candidate !== null &&
  (candidate as { $$typeof?: symbol }).$$typeof === LAZY;

describe("bindAnalyticsHost", () => {
  it("keeps the report tier off the boot binding", () => {
    bindAnalyticsHost();
    const host = getAnalyticsHost();

    // Home paints from the core hooks only: the widget registry, report libs and
    // collection surface arrive with `ensureAnalyticsReportBindings`.
    expect(host.dashboardWidgetRegistry).toEqual({});
    expect(host.reportLibs).toEqual({});
    expect(host.reportModuleAdapters).toEqual({});
    expect(typeof host.ensureReportBindings).toBe("function");
    expect(typeof host.usePermissions).toBe("function");
    expect(typeof host.collections.hostHooks).toBe("object");
  });

  it("installs lazily-bound report adapters and libs when the report tier loads", async () => {
    bindAnalyticsHost();
    await ensureAnalyticsReportBindings();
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

    // The registry Home renders widgets from, and the libs Reports read.
    expect(Object.keys(host.dashboardWidgetRegistry).length).toBeGreaterThan(0);
    expect(typeof (host.reportLibs as Record<string, unknown>).useBranding).toBe("function");
    // The collection namespaces are merged, not replaced.
    expect(typeof host.collections.students).toBe("object");
    expect(typeof host.collections.hostHooks).toBe("object");
  });
});
