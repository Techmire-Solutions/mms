import type React from "react";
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
import { useBranding } from "@/tenant/hooks/useBranding";
import { useModuleAccess } from "@/tenant/hooks/useModuleAccess";
import { useNotificationReadState } from "@/tenant/hooks/notifications/useNotificationReadState";
import { useOpenTenantNotification } from "@/tenant/hooks/notifications/useOpenTenantNotification";
import { ChartTooltip, ChartTooltipRow } from "@mms/ui/app/ChartTooltip";

/**
 * Shell-critical analytics bindings.
 *
 * The dashboard's first paint needs exactly these hooks: permissions, currency,
 * dashboard config, branding, module access and notification read state. The
 * report-tier surface — 14 module collection namespaces, the widget registry,
 * chart primitives and the report libs — is *not* part of that first paint:
 * binding it here pulled ~140 KiB Brotli and ~200 requests of module collection
 * graph onto the Home boot path, and paid for it again in React render time.
 *
 * `ensureAnalyticsReportBindings` is the single lazy door to that surface; the
 * widget tier and every Reports tab await it before their first render.
 */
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
      hostHooks: {
        useBranding,
        useOpenTenantNotification,
        useNotificationReadState,
        useModuleAccess,
      },
    } as unknown as AnalyticsHostValue["collections"],
    ChartTooltip: ChartTooltip as unknown as React.ComponentType<Record<string, unknown>>,
    ChartTooltipRow: ChartTooltipRow as unknown as React.ComponentType<Record<string, unknown>>,
    // Placeholders until `ensureAnalyticsReportBindings` merges the real ones.
    SessionsTable: nullComponent,
    MessagingReportsVolumeChart: nullComponent,
    dashboardWidgetRegistry: {},
    reportModuleAdapters: {},
    reportLibs: {},
    ensureReportBindings: ensureAnalyticsReportBindings,
  });
}

function nullComponent(): null {
  return null;
}

let reportBindingsPromise: Promise<void> | null = null;

/** Loads and installs the report-tier bindings exactly once. */
export function ensureAnalyticsReportBindings(): Promise<void> {
  reportBindingsPromise ??= import("@/providers/analyticsReportBindings").then((module) =>
    module.installAnalyticsReportBindings(),
  );
  return reportBindingsPromise;
}
