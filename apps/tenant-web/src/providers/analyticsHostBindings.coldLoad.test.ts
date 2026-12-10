import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The report bindings merge into the core analytics host, and `getAnalyticsHost()`
 * throws in production when nothing configured it. `ReportAnalyticsHostScope` starts
 * `ensureAnalyticsReportBindings()` from its module body — before its bridge renders —
 * so a Reports tab reached on a cold load (deep link or refresh, no Home visit) used to
 * install the report tier against an unconfigured host. Test mode hid this behind the
 * host's test fallback, so this file runs in production mode on a fresh module registry.
 */
describe("ensureAnalyticsReportBindings cold load", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("configures the core host before installing the report bindings", async () => {
    // Arrange — no `bindAnalyticsHost()` call anywhere: the Reports tab never ran it.
    vi.resetModules();
    vi.stubEnv("MODE", "production");
    const { ensureAnalyticsReportBindings } = await import("@/providers/analyticsHostBindings");

    // Act
    await expect(ensureAnalyticsReportBindings()).resolves.toBeUndefined();

    // Assert
    const { getAnalyticsHost } = await import("@mms/mod-analytics/frontend/tenant/host");
    const host = getAnalyticsHost();
    expect(typeof host.collections.finance).toBe("object");
    expect(typeof host.collections.hasanat).toBe("object");
    expect(typeof host.usePermissions).toBe("function");
  });
});
