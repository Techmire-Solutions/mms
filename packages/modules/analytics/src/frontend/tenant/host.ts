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
}

let configured: AnalyticsHostValue | null = null;

/** Composition-root binding; called by the app provider bridge. */
export function configureAnalyticsHost(next: AnalyticsHostValue): void {
  configured = next;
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
