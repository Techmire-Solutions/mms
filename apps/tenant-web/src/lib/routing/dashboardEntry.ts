import React from "react";

/**
 * Home dashboard loader: the analytics host binds the dashboard widget
 * registry, report adapters and chart primitives, so it is loaded together
 * with the page (and only here) instead of at the authenticated shell root.
 */
export function loadDashboardEntry(): Promise<{ default: React.ComponentType }> {
  return Promise.all([
    import("@mms/mod-analytics/frontend/tenant"),
    import("@/providers/AnalyticsHostScope"),
  ]).then(([analytics, scope]) => ({
    default: function DashboardRoute(): React.JSX.Element {
      return React.createElement(
        scope.AnalyticsHostScope,
        null,
        React.createElement(analytics.DashboardPage),
      );
    },
  }));
}
