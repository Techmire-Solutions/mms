import type {
  EmailIntegrationApi,
  SmsIntegrationApi,
  WhatsappIntegrationApi,
} from "@/components/app/IntegrationPanels/types";
import {
  fetchPlatformEmailIntegration,
  savePlatformEmailIntegration,
  testPlatformEmailIntegration,
} from "@/lib/platformEmailIntegrationApi";
import {
  fetchPlatformSmsIntegration,
  savePlatformSmsIntegration,
  testPlatformSmsIntegration,
} from "@/lib/platformSmsIntegrationApi";
import {
  fetchPlatformWhatsappIntegration,
  savePlatformWhatsappIntegration,
  testPlatformWhatsappIntegration,
} from "@/lib/platformWhatsappIntegrationApi";

/** Platform apex adapters for the shared integration panels (no tenant query invalidation). */
export const PLATFORM_EMAIL_INTEGRATION_API: EmailIntegrationApi = {
  fetchConfig: fetchPlatformEmailIntegration,
  saveConfig: savePlatformEmailIntegration,
  testConfig: () => testPlatformEmailIntegration(),
};

export const PLATFORM_SMS_INTEGRATION_API: SmsIntegrationApi = {
  fetchConfig: fetchPlatformSmsIntegration,
  saveConfig: savePlatformSmsIntegration,
  testConfig: (testPhone) => testPlatformSmsIntegration(testPhone),
};

export const PLATFORM_WHATSAPP_INTEGRATION_API: WhatsappIntegrationApi = {
  fetchConfig: fetchPlatformWhatsappIntegration,
  saveConfig: savePlatformWhatsappIntegration,
  testConfig: (testPhone) => testPlatformWhatsappIntegration(testPhone),
};
