import {
  mergeWhatsappIntegrationConfig,
  type WhatsappIntegrationConfig,
  type WhatsappIntegrationSecrets,
  type WhatsappProviderId,
} from "@mms/contracts";
import { createIntegrationConfigService } from "../deps.js";
import {
  getPlatformWhatsappIntegrationRow,
  upsertPlatformWhatsappIntegrationConfigRow,
  upsertPlatformWhatsappIntegrationSecretsRow,
} from "../repository/db/platformWhatsappIntegrationRepository.js";
import { type PlatformWhatsappIntegrationRow } from "@mms/db/schema/platform";

function rowToConfig(row: PlatformWhatsappIntegrationRow): WhatsappIntegrationConfig {
  const overrides: Partial<WhatsappIntegrationConfig> = {
    providerId: row.providerId as WhatsappProviderId,
    accountId: row.accountId,
    senderId: row.senderId,
    connected: row.connected,
    hasCredentials: row.hasCredentials,
  };

  if (row.phoneNumberId) overrides.phoneNumberId = row.phoneNumberId;
  if (row.apiBaseUrl) overrides.apiBaseUrl = row.apiBaseUrl;
  if (row.lastTestAt) overrides.lastTestAt = row.lastTestAt.toISOString();
  if (row.lastTestOk != null) overrides.lastTestOk = row.lastTestOk;
  if (row.lastError) overrides.lastError = row.lastError;

  return mergeWhatsappIntegrationConfig(overrides);
}

interface IntegrationConfigServiceRuntime {
  loadConfig: () => Promise<WhatsappIntegrationConfig>;
  saveConfig: (config: Partial<WhatsappIntegrationConfig>) => Promise<WhatsappIntegrationConfig>;
  loadSecrets: () => Promise<WhatsappIntegrationSecrets>;
  saveSecrets: (secrets: WhatsappIntegrationSecrets) => Promise<void>;
  markTestResult: (ok: boolean, error?: string) => Promise<WhatsappIntegrationConfig>;
}

let serviceInstance: IntegrationConfigServiceRuntime | null = null;
function serviceRuntime(): IntegrationConfigServiceRuntime {
  return (serviceInstance ??= createIntegrationConfigService<
    WhatsappIntegrationConfig,
    WhatsappIntegrationSecrets,
    PlatformWhatsappIntegrationRow
  >({
    rowToConfig,
    emptyConfig: () => mergeWhatsappIntegrationConfig(null),
    mergeConfig: (config: Partial<WhatsappIntegrationConfig>) =>
      mergeWhatsappIntegrationConfig(config),
    loadRow: () => getPlatformWhatsappIntegrationRow(),
    upsertConfig: (config: WhatsappIntegrationConfig) =>
      upsertPlatformWhatsappIntegrationConfigRow(config),
    upsertSecrets: (secrets: WhatsappIntegrationSecrets) =>
      upsertPlatformWhatsappIntegrationSecretsRow(secrets),
    secretsFromRow: (row: PlatformWhatsappIntegrationRow) => {
      const secrets: WhatsappIntegrationSecrets = {};
      if (row.accountSecret) secrets.accountSecret = row.accountSecret;
      return secrets;
    },
    tenantScoped: false,
  }) as IntegrationConfigServiceRuntime);
}

export function loadPlatformWhatsappIntegrationConfig(): Promise<WhatsappIntegrationConfig> {
  return serviceRuntime().loadConfig();
}
export function savePlatformWhatsappIntegrationConfig(
  config: Partial<WhatsappIntegrationConfig>,
): Promise<WhatsappIntegrationConfig> {
  return serviceRuntime().saveConfig(config);
}
export function loadPlatformWhatsappIntegrationSecrets(): Promise<WhatsappIntegrationSecrets> {
  return serviceRuntime().loadSecrets();
}
export function savePlatformWhatsappIntegrationSecrets(
  secrets: WhatsappIntegrationSecrets,
): Promise<void> {
  return serviceRuntime().saveSecrets(secrets);
}
export function markPlatformWhatsappIntegrationTestResult(
  ok: boolean,
  error?: string,
): Promise<WhatsappIntegrationConfig> {
  return serviceRuntime().markTestResult(ok, error);
}
