import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PlatformDashboard } from "@/platform/features/dashboard/components/PlatformDashboard";

const state = vi.hoisted(() => ({ canWorkspaces: true }));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (k: string) => k,
  }),
}));

vi.mock("@/hooks/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));

vi.mock("@/platform/hooks/usePlatformPermissions", () => ({
  usePlatformPermissions: () => ({
    platformUser: { id: "admin-1", name: "Zaid", email: "zaid@example.com" },
    isSuperUser: true,
    canWorkspaces: state.canWorkspaces,
    canOnboard: true,
    canSystem: true,
    canAdmins: true,
  }),
}));

vi.mock("@/platform/features/workspaces/hooks/usePlatformWorkspaceMetrics", () => ({
  usePlatformWorkspaceMetrics: () => ({
    data: { total: 3, active: 2, inactive: 1 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/platform/features/system/hooks/usePlatformTelemetry", () => ({
  usePlatformActivityTrend: () => ({
    data: [
      { month: "Jan", tenants: 1, ops: 2 },
      { month: "Feb", tenants: 2, ops: 4 },
    ],
  }),
}));

vi.mock("@/platform/features/dashboard/components/PlatformDashboardBanner", () => ({
  PlatformDashboardBanner: () => <div data-testid="dashboard-banner">banner</div>,
}));

vi.mock("@/platform/features/dashboard/components/PlatformDashboardCharts", () => ({
  PlatformDashboardCharts: () => <div data-testid="dashboard-charts">charts</div>,
}));

vi.mock("@/platform/features/dashboard/components/PlatformDashboardQuickActions", () => ({
  PlatformDashboardQuickActions: () => <div data-testid="dashboard-actions">actions</div>,
}));

vi.mock("@/platform/features/dashboard/components/PlatformDashboardTelemetry", () => ({
  PlatformDashboardTelemetry: () => <div data-testid="dashboard-health-summary">health</div>,
}));

vi.mock("@/platform/features/dashboard/components/PlatformDashboardFleet", () => ({
  PlatformDashboardFleet: () => <div data-testid="dashboard-fleet">fleet</div>,
}));

vi.mock("@mms/fe-core/components/ModuleCommandMetricsGrid", () => ({
  ModuleCommandMetricsGrid: () => <div data-testid="dashboard-metrics">metrics</div>,
}));

describe("PlatformDashboard section order", () => {
  it("places banner and metrics before fleet, charts, and health summary CTA", () => {
    const html = renderToStaticMarkup(<PlatformDashboard />);

    const banner = html.indexOf('data-testid="dashboard-banner"');
    const metrics = html.indexOf('data-testid="dashboard-metrics"');
    const fleet = html.indexOf('data-testid="dashboard-fleet"');
    // Lazy charts render their Suspense placeholder during static markup.
    const charts = Math.max(
      html.indexOf('data-testid="dashboard-charts"'),
      html.indexOf('data-testid="dashboard-charts-fallback"'),
    );
    const health = html.indexOf('data-testid="dashboard-health-summary"');

    expect(banner).toBeGreaterThan(-1);
    expect(metrics).toBeGreaterThan(banner);
    expect(fleet).toBeGreaterThan(metrics);
    expect(charts).toBeGreaterThan(fleet);
    expect(health).toBeGreaterThan(charts);
  });

  it("shows a no-access empty state instead of a skeleton when the admin lacks workspaces", () => {
    state.canWorkspaces = false;
    try {
      const html = renderToStaticMarkup(<PlatformDashboard />);
      expect(html).toContain("platform.noAccessTitle");
      expect(html).not.toContain('data-testid="dashboard-metrics"');
    } finally {
      state.canWorkspaces = true;
    }
  });
});
