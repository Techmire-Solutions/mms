import type { ComponentType } from "react";

export type AnalyticsHostHook<Args extends unknown[] = any[], Result = any> = (
  ...args: Args
) => Result;

/** Structural shapes for the app-bound hooks the analytics module narrows at the call site. */
export interface HostPermissions {
  can: (permission: string) => boolean;
  role: string;
  permissions?: string[];
}

export interface HostModulePermissions {
  canRead: boolean;
  canWrite: boolean;
  canDelete: boolean;
  canManage: boolean;
}

export interface HostFinanceCurrency {
  formatCurrency: (value: number | string | null | undefined) => string;
  activeCurrency: { code: string };
}

export interface AnalyticsHostValue {
  useCurrency: AnalyticsHostHook;
  useFinanceCurrency: AnalyticsHostHook;
  useDashboardConfig: AnalyticsHostHook;
  useSavedReportsSource: AnalyticsHostHook;
  useBrandPalette: AnalyticsHostHook;
  usePermissions: AnalyticsHostHook;
  useModulePermissions: AnalyticsHostHook;
  useIsAdminViewer: AnalyticsHostHook;
  collections: Record<string, Record<string, AnalyticsHostHook> & Record<string, unknown>>;
  ChartTooltip: ComponentType<Record<string, unknown>>;
  ChartTooltipRow: ComponentType<Record<string, unknown>>;
  SessionsTable: ComponentType<Record<string, unknown>>;
  MessagingReportsVolumeChart: ComponentType<Record<string, unknown>>;
  dashboardWidgetRegistry: Record<string, unknown>;
  reportModuleAdapters: Record<string, ComponentType<Record<string, unknown>>>;
  reportLibs: Record<string, unknown>;
  /**
   * Installs the report-tier bindings (collection hooks, widget registry, report
   * libs) on demand. Home ships only the core hooks; anything that renders a
   * report or pinned-widget surface awaits this before its first render.
   */
  ensureReportBindings?: () => Promise<void>;
}

let configured: AnalyticsHostValue | null = null;

/** Composition-root binding; called by the app provider bridge. */
export function configureAnalyticsHost(next: AnalyticsHostValue): void {
  configured = next;
}

/**
 * Merges a late binding pass into the configured host.
 *
 * The composition root installs the shell-critical hooks first (they must exist
 * on the very first render) and the report-tier surface afterwards, so a report
 * chunk can add its bindings without re-declaring the core ones.
 */
export function mergeAnalyticsHost(patch: Partial<AnalyticsHostValue>): void {
  if (!configured) {
    configured = { ...TEST_HOST, ...patch };
    return;
  }
  configured = { ...configured, ...patch };
}

/** App-bound analytics host. Module UI never imports `@/…`. */
export function getAnalyticsHost(): AnalyticsHostValue {
  if (configured) return configured;
  if (import.meta.env?.MODE === "test") return TEST_HOST;
  throw new Error("Analytics host is not configured (call configureAnalyticsHost)");
}

const T = () => null;
const allow = () => true;
const TEST_HOST: AnalyticsHostValue = {
  useCurrency: () => ({ format: (v: unknown) => String(v), currency: "PKR" }),
  useFinanceCurrency: () => ({ format: (v: unknown) => String(v), currency: "PKR" }),
  useDashboardConfig: () => ({ config: {} }),
  useSavedReportsSource: () => ({ savedReports: [] }),
  useBrandPalette: () => ({ palette: {} }),
  usePermissions: () => ({ can: allow, permissions: [] }),
  useModulePermissions: () => ({ canRead: true, canWrite: true, canManage: true, canDelete: true }),
  useIsAdminViewer: () => true,
  collections: {},
  ChartTooltip: T,
  ChartTooltipRow: T,
  SessionsTable: T,
  MessagingReportsVolumeChart: T,
  dashboardWidgetRegistry: {},
  reportModuleAdapters: {},
  reportLibs: {},
};
