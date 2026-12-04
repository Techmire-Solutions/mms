import { canSendWhatsAppNotifications, type GlobalSettings } from "@mms/contracts";
import {
  loadWhatsappIntegrationConfig,
  loadWhatsappIntegrationSecrets,
} from "./whatsappIntegrationService.js";
import { loadGlobalSettings as loadTenantGlobalSettings } from "../globalSettingsService.js";
import {
  sendWhatsAppViaProvider,
  type SendWhatsappInput,
  type SendWhatsappResult,
} from "./sendWhatsAppViaProvider.js";

export type { SendWhatsappInput, SendWhatsappResult };

async function dispatchViaActiveProvider(to: string, body: string): Promise<SendWhatsappResult> {
  return sendWhatsAppViaProvider(
    async () => ({
      config: await loadWhatsappIntegrationConfig(),
      secrets: await loadWhatsappIntegrationSecrets(),
    }),
    { to, body },
  );
}

/**
 * Sends a WhatsApp message using the tenant's configured provider when notifications are enabled.
 */
export async function sendTenantWhatsApp(
  input: SendWhatsappInput,
  settings?: GlobalSettings,
): Promise<SendWhatsappResult> {
  const globalSettings = settings ?? (await loadTenantGlobalSettings());
  if (!canSendWhatsAppNotifications(globalSettings)) {
    return { sent: false, reason: "notifications_disabled" };
  }

  return dispatchViaActiveProvider(input.to, input.body);
}

/** Quick connectivity check for the active WhatsApp provider. */
export async function verifyWhatsAppTransport(testPhone: string): Promise<SendWhatsappResult> {
  return dispatchViaActiveProvider(
    testPhone,
    "Your MMS workspace WhatsApp integration is active and connected.",
  );
}
