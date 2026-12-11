import React from "react";
import {
  ChevronDown,
  GraduationCap,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Presentation,
  UserCheck,
} from "lucide-react";
import { SESSION_MESSAGE_AUDIENCES, type AppTranslationKey, type Session } from "@mms/contracts";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@mms/ui";
import { useTranslation } from "@mms/fe-core/i18n";
import { TenantMessageComposerLauncher } from "../host/TenantMessageComposerLauncher";
import {
  useSessionMessageActions,
  type SessionMessageChannel,
} from "../hooks/useSessionMessageActions";

const AUDIENCE_META: Record<
  (typeof SESSION_MESSAGE_AUDIENCES)[number],
  { labelKey: AppTranslationKey; icon: typeof UserCheck }
> = {
  faculty: { labelKey: "sessions.message.faculty", icon: UserCheck },
  students: { labelKey: "sessions.message.students", icon: GraduationCap },
  teachers: { labelKey: "sessions.message.teachers", icon: Presentation },
};

const CHANNELS: readonly {
  id: SessionMessageChannel;
  labelKey: AppTranslationKey;
  icon: typeof MessageCircle;
}[] = [
  { id: "whatsapp", labelKey: "messaging.channel.whatsapp", icon: MessageCircle },
  { id: "sms", labelKey: "messaging.channel.sms", icon: MessageSquare },
  { id: "email", labelKey: "messaging.channel.email", icon: Mail },
];

export interface SessionMessageActionsProps {
  session: Session;
  className?: string;
}

/**
 * Session-level bulk messaging: message all faculty, all enrolled students, or all teachers
 * assigned to the session, through the standard tenant message composer.
 *
 * The audience is resolved server-side on selection (one request per action), so the menu never
 * loads the session roster up front. Channel is chosen per action, matching the class/attendance
 * messaging menus.
 */
export function SessionMessageActions({
  session,
  className,
}: SessionMessageActionsProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const { pending, send, messagingTarget, closeComposer, canWriteMessaging } =
    useSessionMessageActions(String(session.id));

  if (!canWriteMessaging || session.deletedAt) return null;
  const busy = pending !== null;

  return (
    <div className={className}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 gap-1.5"
            disabled={busy}
            aria-busy={busy || undefined}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <MessageSquare className="size-4" aria-hidden />
            )}
            {t("sessions.message.action")}
            <ChevronDown className="size-3.5 opacity-70" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {SESSION_MESSAGE_AUDIENCES.map((audience) => {
            const meta = AUDIENCE_META[audience];
            const Icon = meta.icon;
            return (
              <DropdownMenuSub key={audience}>
                <DropdownMenuSubTrigger>
                  <Icon className="me-2 size-4" aria-hidden />
                  {t(meta.labelKey)}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {CHANNELS.map((channel) => {
                    const ChannelIcon = channel.icon;
                    return (
                      <DropdownMenuItem
                        key={channel.id}
                        disabled={busy}
                        onSelect={() => {
                          void send(audience, channel.id);
                        }}
                      >
                        <ChannelIcon className="me-2 size-4" aria-hidden />
                        {t(channel.labelKey)}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <TenantMessageComposerLauncher messagingTarget={messagingTarget} onClose={closeComposer} />
    </div>
  );
}
