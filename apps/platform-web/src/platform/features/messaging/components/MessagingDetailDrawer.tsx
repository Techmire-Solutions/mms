import React from "react";
import { MessageSquare, RotateCcw, Trash2, Users } from "lucide-react";
import { Badge, Button } from "@mms/ui";
import { DetailDrawerShell } from "@mms/fe-core/components/DetailDrawerShell";
import { SectionCard } from "@/components/app/SectionCard";
import { useTranslation } from "@mms/fe-core/i18n";
import type { AppTranslationKey, PlatformMessageDto } from "@mms/contracts";
import { PLATFORM_MESSAGING_CHANNEL_LABEL_KEYS } from "@/platform/features/messaging/lib/platformMessagingChannels";

const STATUS_LABEL_KEYS: Record<PlatformMessageDto["status"], AppTranslationKey> = {
  queued: "platform.messaging.status.queued",
  sending: "platform.messaging.status.sending",
  sent: "platform.messaging.status.sent",
  delivered: "platform.messaging.status.delivered",
  failed: "platform.messaging.status.failed",
};

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/** Read-only message detail drawer with delete/restore action and per-recipient delivery outcomes. */
export function MessagingDetailDrawer({
  message,
  viewingDeleted = false,
  onClose,
  onDelete,
  onRestore,
}: {
  message: PlatformMessageDto;
  viewingDeleted?: boolean;
  onClose: () => void;
  onDelete: (id: string) => void;
  onRestore?: (id: string) => void;
}): React.JSX.Element {
  const { t } = useTranslation();

  const fields: Array<[string, string]> = [
    [t("platform.messaging.channel"), t(PLATFORM_MESSAGING_CHANNEL_LABEL_KEYS[message.channel])],
    [t("platform.messaging.status"), t(STATUS_LABEL_KEYS[message.status])],
    [t("platform.messaging.recipients"), String(message.recipientSnapshot.length)],
    [t("platform.messaging.createdAt"), formatTimestamp(message.createdAt)],
    [t("platform.messaging.scheduledAt"), formatTimestamp(message.scheduledAt)],
    [t("platform.messaging.sentAt"), formatTimestamp(message.sentAt)],
  ];

  return (
    <DetailDrawerShell
      open
      onClose={onClose}
      title={message.subject ?? t(PLATFORM_MESSAGING_CHANNEL_LABEL_KEYS[message.channel])}
      subtitle={t("platform.messaging.log")}
      badge={
        <Badge
          tone={
            message.status === "sent" || message.status === "delivered"
              ? "success"
              : message.status === "failed"
                ? "destructive"
                : "muted"
          }
          size="sm"
        >
          {t(STATUS_LABEL_KEYS[message.status])}
        </Badge>
      }
      icon={MessageSquare}
      ariaLabel={message.subject ?? message.channel}
      headerActions={
        viewingDeleted && onRestore ? (
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => onRestore(message.id)}>
            {t("common.restore")}
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            className="text-destructive"
            onClick={() => onDelete(message.id)}
          >
            {t("common.delete")}
          </Button>
        )
      }
    >
      <SectionCard title={t("platform.messaging.body")} icon={MessageSquare}>
        <p className="whitespace-pre-wrap text-sm text-foreground">{message.body}</p>
      </SectionCard>

      <SectionCard title={t("platform.messaging.log")} icon={MessageSquare}>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label} className="space-y-1">
              <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
              <dd className="text-sm text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      <SectionCard title={t("platform.messaging.recipients")} icon={Users}>
        <ul className="divide-y divide-border">
          {message.recipientSnapshot.map((recipient) => (
            <li
              key={`${recipient.contactId}-${recipient.address}`}
              className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{recipient.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{recipient.address}</p>
                </div>
                {recipient.status ? (
                  <Badge tone={recipient.status === "sent" ? "success" : "destructive"} size="sm">
                    {t(STATUS_LABEL_KEYS[recipient.status])}
                  </Badge>
                ) : null}
              </div>
              {recipient.error ? (
                <p className="text-xs text-destructive">{recipient.error}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </SectionCard>
    </DetailDrawerShell>
  );
}
