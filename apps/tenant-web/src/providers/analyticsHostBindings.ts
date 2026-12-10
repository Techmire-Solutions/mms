import React from "react";
import {
  configureAnalyticsHost,
  type AnalyticsHostValue,
} from "@mms/mod-analytics/frontend/tenant/host";
import { usePermissions, useModulePermissions } from "@/tenant/hooks/usePermissions";
import { useCurrency, useFinanceCurrency } from "@/hooks/useCurrency";
import { useDashboardConfig } from "@/hooks/useDashboardConfig";
import * as savedReportsSource from "@/hooks/useSavedReportsSource";
import { useBrandPalette } from "@/lib/contexts/BrandingPaletteContext";
import { useIsAdminViewer } from "@/tenant/hooks/useViewerRole";
import * as accounting from "@/tenant/hooks/collections/accounting";
import * as attendance from "@/tenant/hooks/collections/attendance";
import * as contacts from "@/tenant/hooks/collections/contacts";
import * as enrollments from "@/tenant/hooks/collections/enrollments";
import * as examinations from "@/tenant/hooks/collections/examinations";
import * as faculty from "@/tenant/hooks/collections/faculty";
import * as finance from "@/tenant/hooks/collections/finance";
import * as hasanat from "@/tenant/hooks/collections/hasanat";
import * as messaging from "@/tenant/hooks/collections/messaging";
import * as obligations from "@/tenant/hooks/collections/obligations";
import * as questionBank from "@/tenant/hooks/collections/questionBank";
import * as sessions from "@/tenant/hooks/collections/sessions";
import * as students from "@/tenant/hooks/collections/students";
import * as users from "@/tenant/hooks/collections/users";
import * as dashboardWidgets from "@/components/dashboard-widgets/registry";
import * as charts from "@/components/dashboard-widgets/charts/chartPrimitives";
import * as appDb from "@/lib/db";
import * as dashboardWidgetLib from "@/lib/dashboardWidgets";
import * as facultyAssignment from "@/lib/faculty/facultyAssignment";
import * as facultyStatusUi from "@/lib/faculty/facultyStatusUi";
import * as studentStatusUi from "@/lib/students/studentStatusUi";
import * as enrollmentStatusBadge from "@/lib/ui/enrollmentStatusBadge";
import * as chartDirection from "@/lib/ui/chartDirection";
import * as buildDashboardNotifications from "@/lib/buildDashboardNotifications";
import * as settingsDeepLink from "@/lib/config/settingsDeepLink";
import { useBranding } from "@/tenant/hooks/useBranding";
import { useModuleAccess } from "@/tenant/hooks/useModuleAccess";
import { useContactConfig } from "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext";
import * as pinnedWidgetsFacade from "@/tenant/components/reports/pinnedWidgetsFacade";
import { useNotificationReadState } from "@/tenant/hooks/notifications/useNotificationReadState";
import { useOpenTenantNotification } from "@/tenant/hooks/notifications/useOpenTenantNotification";
import { ChartTooltip, ChartTooltipRow } from "@mms/ui/app/ChartTooltip";

/**
 * Report-tier surfaces and report-only widgets are bound as *components*, so they
 * can be lazy. Home renders the dashboard, never a Reports tab, yet a static
 * binding pulled every module's report graph (data grids, export toolbars, chart
 * primitives, per-report controllers) onto the dashboard's critical path — 47
 * chunks and ~93 KiB Brotli that the first paint never touched.
 *
 * The host shims (`host/moduleReportAdapters`, `host/SessionsTable`,
 * `host/MessagingReportsVolumeChart`) render these under a `Suspense` boundary, so
 * the report tier streams the component in on first render instead of blocking boot.
 */
const lazyNamed = (
  loader: () => Promise<Record<string, unknown>>,
  name: string,
): React.ComponentType<Record<string, unknown>> =>
  React.lazy(() =>
    loader().then((module) => ({
      default: module[name] as React.ComponentType<Record<string, unknown>>,
    })),
  ) as unknown as React.ComponentType<Record<string, unknown>>;

const moduleReportAdapters: Record<string, React.ComponentType<Record<string, unknown>>> = {
  AutoGrading: lazyNamed(
    () => import("@mms/mod-question-bank/frontend/tenant/components/AutoGrading"),
    "AutoGrading",
  ),
  PerformanceAnalytics: lazyNamed(
    () => import("@mms/mod-question-bank/frontend/tenant/components/PerformanceAnalytics"),
    "PerformanceAnalytics",
  ),
  UsersCommandMetrics: lazyNamed(
    () => import("@mms/mod-iam/frontend/tenant/components/UsersCommandMetrics"),
    "UsersCommandMetrics",
  ),
  ActivityLogs: lazyNamed(
    () => import("@mms/mod-iam/frontend/tenant/components/ActivityLogs"),
    "ActivityLogs",
  ),
  EnrollmentReports: lazyNamed(
    () => import("@mms/mod-enrollments/frontend/tenant/components/EnrollmentReports"),
    "EnrollmentReports",
  ),
  FinancialReports: lazyNamed(
    () => import("@mms/mod-accounting/frontend/tenant/components/FinancialReports"),
    "FinancialReports",
  ),
  ObligationsSummary: lazyNamed(
    () => import("@mms/mod-obligations/frontend/tenant/components/ObligationsSummary"),
    "ObligationsSummary",
  ),
};

const SessionsTable = React.lazy(() => import("@/components/dashboard-widgets/SessionsTable"));
const MessagingReportsVolumeChart = React.lazy(() =>
  import("@/tenant/components/reports/MessagingReportsVolumeChart").then((module) => ({
    default: module.MessagingReportsVolumeChart,
  })),
);

/** Binds the app's report collections, widget registry and report libs into the analytics host. */
export function bindAnalyticsHost(): void {
  configureAnalyticsHost({
    useCurrency,
    useFinanceCurrency,
    useDashboardConfig,
    useSavedReportsSource: savedReportsSource.useGenericSavedReportsSource,
    useBrandPalette,
    usePermissions,
    useModulePermissions,
    useIsAdminViewer,
    collections: {
      accounting: accounting as unknown as Record<string, unknown>,
      attendance: attendance as unknown as Record<string, unknown>,
      contacts: contacts as unknown as Record<string, unknown>,
      enrollments: enrollments as unknown as Record<string, unknown>,
      examinations: examinations as unknown as Record<string, unknown>,
      faculty: faculty as unknown as Record<string, unknown>,
      finance: finance as unknown as Record<string, unknown>,
      hasanat: hasanat as unknown as Record<string, unknown>,
      messaging: messaging as unknown as Record<string, unknown>,
      obligations: obligations as unknown as Record<string, unknown>,
      questionBank: questionBank as unknown as Record<string, unknown>,
      sessions: sessions as unknown as Record<string, unknown>,
      students: students as unknown as Record<string, unknown>,
      users: users as unknown as Record<string, unknown>,
      hostHooks: {
        useBranding,
        useOpenTenantNotification,
        useNotificationReadState,
        useModuleAccess,
      },
    } as unknown as AnalyticsHostValue["collections"],
    ChartTooltip: ChartTooltip as unknown as React.ComponentType<Record<string, unknown>>,
    ChartTooltipRow: ChartTooltipRow as unknown as React.ComponentType<Record<string, unknown>>,
    SessionsTable: SessionsTable as unknown as React.ComponentType<Record<string, unknown>>,
    MessagingReportsVolumeChart: MessagingReportsVolumeChart as unknown as React.ComponentType<
      Record<string, unknown>
    >,
    dashboardWidgetRegistry: {
      ...(dashboardWidgets as unknown as Record<string, unknown>),
      ...(charts as unknown as Record<string, unknown>),
    },
    reportModuleAdapters: moduleReportAdapters as unknown as Record<
      string,
      React.ComponentType<Record<string, unknown>>
    >,
    reportLibs: {
      ...appDb,
      ...dashboardWidgetLib,
      ...facultyAssignment,
      ...facultyStatusUi,
      ...studentStatusUi,
      ...enrollmentStatusBadge,
      ...chartDirection,
      ...buildDashboardNotifications,
      ...settingsDeepLink,
      ...(pinnedWidgetsFacade as unknown as Record<string, unknown>),
      useBranding,
      useContactConfig,
      useOpenTenantNotification,
      useNotificationReadState,
      useModuleAccess,
      useGenericSavedReportsSource: savedReportsSource.useGenericSavedReportsSource,
    },
  });
}
