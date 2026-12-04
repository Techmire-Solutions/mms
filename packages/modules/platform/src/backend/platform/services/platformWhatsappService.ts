import {
  loadPlatformWhatsappIntegrationConfig,
  loadPlatformWhatsappIntegrationSecrets,
} from "./platformWhatsappIntegrationService.js";
import { sendWhatsAppViaProvider } from "../deps.js";

export interface SendPlatformWhatsappInput {
  to: string;
  body: string;
}

export interface SendPlatformWhatsappResult {
  sent: boolean;
  reason?: "notifications_disabled" | "not_configured" | "transport_error";
  message?: string;
  providerMessageId?: string;
}

async function dispatchViaActiveProvider(
  to: string,
  body: string,
): Promise<SendPlatformWhatsappResult> {
  return sendWhatsAppViaProvider(
    async () => ({
      config: await loadPlatformWhatsappIntegrationConfig(),
      secrets: await loadPlatformWhatsappIntegrationSecrets(),
    }),
    { to, body },
  ) as Promise<SendPlatformWhatsappResult>;
}

/** Sends a WhatsApp message using the platform's configured provider. Caller owns the channel toggle. */
export async function sendPlatformWhatsApp(
  input: SendPlatformWhatsappInput,
): Promise<SendPlatformWhatsappResult> {
  return dispatchViaActiveProvider(input.to, input.body);
}

/** Quick connectivity check for the active platform WhatsApp provider. */
export async function verifyPlatformWhatsappTransport(
  testPhone: string,
): Promise<SendPlatformWhatsappResult> {
  return dispatchViaActiveProvider(testPhone, "Your MMS platform WhatsApp integration is working.");
}
