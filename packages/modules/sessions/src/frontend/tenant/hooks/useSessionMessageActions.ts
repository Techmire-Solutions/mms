import { useCallback, useState } from "react";
import type { SessionMessageAudience } from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { notify } from "@mms/fe-core/notify";
import { isApiError } from "@mms/fe-core/api/errors";
import { useMessageComposerState } from "../host/useMessageComposerState";
import { fetchSessionMessageRecipients } from "./sessionMessageQueries";

export type SessionMessageChannel = "whatsapp" | "sms" | "email";

/**
 * Session bulk-messaging actions: resolve one audience on demand, then open the tenant composer
 * with those recipients. The audience is never loaded up front, and an empty/failed resolution
 * surfaces as a toast instead of an empty composer.
 */
export function useSessionMessageActions(sessionId: string) {
  const { t } = useTranslation();
  const { messagingTarget, openComposer, closeComposer, canWriteMessaging } =
    useMessageComposerState();
  const [pending, setPending] = useState<string | null>(null);

  const send = useCallback(
    async (audience: SessionMessageAudience, channel: SessionMessageChannel): Promise<void> => {
      if (pending) return;
      setPending(`${audience}:${channel}`);
      try {
        const recipients = await fetchSessionMessageRecipients(sessionId, audience);
        if (recipients.length === 0) {
          notify.error(t("sessions.message.empty"));
          return;
        }
        openComposer(channel, recipients);
      } catch (error) {
        notify.error(t("sessions.message.failed"), {
          description: isApiError(error) ? error.message : undefined,
        });
      } finally {
        setPending(null);
      }
    },
    [pending, sessionId, openComposer, t],
  );

  return {
    pending,
    send,
    messagingTarget,
    closeComposer,
    canWriteMessaging,
  };
}
