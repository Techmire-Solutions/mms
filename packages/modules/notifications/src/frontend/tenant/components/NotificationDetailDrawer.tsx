import React from "react";
import { Bell } from "lucide-react";
import { Badge, Button } from "@mms/ui";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { useTranslation } from "@mms/fe-core/i18n";
import { DASHBOARD_NOTIFICATION_ICONS } from "../host/dashboardNotificationIcons";
import type { TenantNotification } from "../lib/notificationsTypes";

export interface NotificationDetailDrawerProps {
  notification: TenantNotification | null;
  onClose: () => void;
  /** Marks the notification read and navigates to its source record. */
  onOpenTarget?: (notification: TenantNotification) => void;
}

/** Read-only notification detail drawer with the click-through action. */
export function NotificationDetailDrawer({
  notification,
  onClose,
  onOpenTarget,
}: NotificationDetailDrawerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (!notification) return null;

  const meta = DASHBOARD_NOTIFICATION_ICONS[notification.type];
  const Icon = meta?.icon ?? Bell;
  const canOpen = Boolean(notification.target && onOpenTarget);

  return (
    <DetailDrawerShell
      open
      onClose={onClose}
      title={notification.title}
      subtitle={notification.time}
      icon={Icon}
      size="md"
      badge={
        notification.urgent ? (
          <Badge pill variant="destructive" className="uppercase tracking-wider">
            {t("notifications.urgentLabel")}
          </Badge>
        ) : undefined
      }
      footer={
        canOpen ? (
          <Button type="button" className="min-h-11" onClick={() => onOpenTarget?.(notification)}>
            {t("notifications.openTarget")}
          </Button>
        ) : undefined
      }
    >
      <div className="text-sm text-foreground text-pretty whitespace-pre-wrap">
        {notification.desc}
      </div>
    </DetailDrawerShell>
  );
}
