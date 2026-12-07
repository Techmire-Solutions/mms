import { useTranslation } from "@mms/fe-core/i18n";
import { useFinanceCurrency } from "@/hooks/useCurrency";
import { todayISO } from "@mms/contracts";
import { usePermissions } from "@/tenant/hooks/usePermissions";
import { resolveDashboardRole } from "@/lib/dashboardRole";
import { useDashboardPreferencesQuery } from "@/tenant/hooks/collections/dashboard";
import { useDashboardSummaryQuery } from "@mms/mod-analytics/frontend/tenant/features/dashboard/hooks/useDashboardSummaryQuery";
import {
  buildDashboardNotifications,
  type DashboardNotificationItem,
} from "@/lib/buildDashboardNotifications";
import { useNotificationReadState } from "@/tenant/hooks/notifications/useNotificationReadState";
import { useStoredNotifications } from "@/tenant/hooks/notifications/useStoredNotifications";

export interface TenantNotification extends DashboardNotificationItem {
  read: boolean;
  /** Set on server-stored notifications, whose read state lives on the server. */
  storedId?: string;
}

/**
 * Tenant shell notifications (popover + `/notifications` page): server-stored events first, then
 * alerts derived from dashboard metrics. Read state goes to the server for stored items and to
 * the per-user UI-state store for derived ones.
 */
export function useTenantNotifications() {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const { formatCurrency } = useFinanceCurrency();
  const { data: preferences } = useDashboardPreferencesQuery();
  const dashboardRole = resolveDashboardRole(can);
  // The bell needs exactly three numbers. Ask the composite summary for only
  // those sections (the server intersects with the caller's readable modules,
  // so a disabled/unreadable module simply comes back absent) instead of
  // mounting the full 10-section dashboard aggregate on every page — and do not
  // poll it: realtime events invalidate it, and the badge refreshes on focus.
  const { summary } = useDashboardSummaryQuery(todayISO(), dashboardRole, {
    sections: ["students", "finance", "attendance"],
    refetchInterval: 0,
  });
  const financeMetrics = summary?.finance;
  const attendanceMetrics = summary?.attendance;
  const studentMetricsInactive = summary?.students?.inactive ?? 0;
  const { isRead, markRead, markAllRead } = useNotificationReadState();
  const stored = useStoredNotifications();

  const items = buildDashboardNotifications(
    dashboardRole,
    {
      outstandingInvoiceCount: financeMetrics?.outstanding ?? 0,
      outstandingBalance: financeMetrics?.outstandingBalance ?? 0,
      attendanceRate:
        attendanceMetrics?.selectedDatePresentRate ?? attendanceMetrics?.overallPresentRate ?? null,
      inactiveStudents: studentMetricsInactive,
    },
    t,
    formatCurrency,
    can,
    {
      lowAttendanceThreshold: preferences.lowAttendanceThreshold,
      urgentAttendanceThreshold: preferences.urgentAttendanceThreshold,
    },
  );

  const notifications: TenantNotification[] = [
    ...stored.items,
    ...items.map((item) => ({ ...item, read: isRead(item) })),
  ];
  const unreadCount = notifications.filter((item) => !item.read).length;

  return {
    notifications,
    unreadCount,
    markRead: (notification: TenantNotification) => {
      if (notification.storedId) stored.markRead(notification.storedId);
      else markRead(notification);
    },
    markAllRead: () => {
      markAllRead(items);
      stored.markAllRead();
    },
  };
}
