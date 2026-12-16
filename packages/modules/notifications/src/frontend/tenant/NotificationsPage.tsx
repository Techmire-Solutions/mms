import React from "react";
import { Bell, CheckCheck } from "lucide-react";
import { ModulePageShell } from "@mms/fe-core/components/ModulePageShell";
import { Button } from "@mms/ui";
import { EmptyState } from "@mms/ui";
import { Badge } from "@mms/ui";
import { WORK_SURFACE } from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { useTenantNotifications } from "./host/useTenantNotifications";
import { useOpenTenantNotification } from "./host/useOpenTenantNotification";
import { NotificationsPageRow } from "./components/NotificationsPageRow";
import { NotificationDetailDrawer } from "./components/NotificationDetailDrawer";
import type { TenantNotification } from "./lib/notificationsTypes";

/** All tenant notifications with click-through to the source record and a mark-all-read action. */
export default function NotificationsPage(): React.JSX.Element {
  const { t } = useTranslation();
  const openNotification = useOpenTenantNotification();
  const { notifications, unreadCount, markRead, markAllRead } = useTenantNotifications();
  const [selected, setSelected] = React.useState<TenantNotification | null>(null);

  return (
    <ModulePageShell
      seoTitle={`MMS - ${t("notifications.title")}`}
      seoDescription={t("notifications.pageSubtitle")}
      headerIcon={Bell}
      headerTitle={t("notifications.title")}
      headerSubtitle={t("notifications.pageSubtitle")}
      headerActions={
        notifications.length > 0 ? (
          <Button
            variant="outline"
            icon={CheckCheck}
            disabled={unreadCount === 0}
            onClick={markAllRead}
          >
            {t("notifications.markAllRead")}
          </Button>
        ) : undefined
      }
    >
      <section aria-labelledby="notifications-list-heading" className={WORK_SURFACE}>
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2
            id="notifications-list-heading"
            className="text-sm font-bold text-foreground text-balance"
          >
            {t("notifications.title")}
          </h2>
          <Badge
            tone={unreadCount > 0 ? "primary" : "muted"}
            size="sm"
            role="status"
            aria-live="polite"
          >
            {unreadCount > 0
              ? t("notifications.unreadCount", { count: unreadCount })
              : t("notifications.allRead")}
          </Badge>
        </header>
        {notifications.length === 0 ? (
          <EmptyState
            title={t("notifications.empty")}
            description={t("notifications.emptyHint")}
            icon={Bell}
            className="py-10"
          />
        ) : (
          <ul className="divide-y divide-border/50">
            {notifications.map((notification) => (
              <li key={notification.id}>
                <NotificationsPageRow
                  notification={notification}
                  onOpen={() => {
                    markRead(notification);
                    setSelected(notification);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <NotificationDetailDrawer
        notification={selected}
        onClose={() => setSelected(null)}
        onOpenTarget={(notification) => {
          setSelected(null);
          openNotification(notification.target);
        }}
      />
    </ModulePageShell>
  );
}
