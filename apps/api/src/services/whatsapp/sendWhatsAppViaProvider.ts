import type { WhatsappIntegrationConfig, WhatsappIntegrationSecrets } from "@mms/contracts";
import { sendMetaWhatsApp } from "./providers/metaProvider.js";
import { sendTwilioWhatsApp } from "./providers/twilioWhatsAppProvider.js";
import { sendInfobipWhatsApp } from "./providers/infobipWhatsAppProvider.js";
import { sendGenericOutboundMessage } from "../messagingOutboundProvider.js";
import type { WhatsappProviderSender } from "./providers/types.js";

export interface SendWhatsappInput {
  to: string;
  body: string;
}

export interface SendWhatsappResult {
  sent: boolean;
  reason?: "notifications_disabled" | "not_configured" | "transport_error";
  message?: string;
  providerMessageId?: string;
}

const PROVIDER_SENDERS: Record<string, WhatsappProviderSender> = {
  logiqueues: sendGenericOutboundMessage,
  meta: sendMetaWhatsApp,
  twilio: sendTwilioWhatsApp,
  infobip: sendInfobipWhatsApp,
  custom: sendGenericOutboundMessage,
};

function sanitizeDispatchPhone(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith("+");
  const digitsOnly = trimmed.replace(/\D/g, "");
  return hasPlus ? `+${digitsOnly}` : digitsOnly;
}

export interface WhatsappProviderLoadResult {
  config: WhatsappIntegrationConfig;
  secrets: WhatsappIntegrationSecrets;
}

/**
 * Shared WhatsApp provider dispatch used by both tenant and platform paths.
 * Callers own the notification-channel toggle check.
 */
export async function sendWhatsAppViaProvider(
  load: () => Promise<WhatsappProviderLoadResult>,
  input: SendWhatsappInput,
): Promise<SendWhatsappResult> {
  const { config, secrets } = await load();
  const accountSecret = secrets.accountSecret ?? "";

  const requiresSenderId = config.providerId !== "custom" && config.providerId !== "logiqueues";
  if (!accountSecret || (requiresSenderId && !config.senderId)) {
    return { sent: false, reason: "not_configured" };
  }

  const send = PROVIDER_SENDERS[config.providerId];
  if (!send) {
    return {
      sent: false,
      reason: "not_configured",
      message: `Unsupported WhatsApp provider: ${config.providerId}`,
    };
  }

  const cleanPhone = sanitizeDispatchPhone(input.to);

  try {
    const result = await send(cleanPhone, input.body, {
      accountId: config.accountId,
      phoneNumberId: config.phoneNumberId,
      accountSecret,
      senderId: config.senderId,
      apiBaseUrl: config.apiBaseUrl,
    });
    if (!result.success) {
      return { sent: false, reason: "transport_error", message: result.error };
    }
    return { sent: true, providerMessageId: result.providerMessageId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to send WhatsApp message";
    return { sent: false, reason: "transport_error", message };
  }
}
