import { eq } from "drizzle-orm";
import { activeDb } from "@mms/db/client";
import * as schema from "@mms/db/schema";
import { type PlatformWhatsappIntegrationRow } from "@mms/db/schema/platform";
import type { WhatsappIntegrationConfig, WhatsappIntegrationSecrets } from "@mms/contracts";
import { DEFAULT_WHATSAPP_INTEGRATION } from "@mms/contracts";

const SINGLETON_ID = "global";

export async function getPlatformWhatsappIntegrationRow(): Promise<PlatformWhatsappIntegrationRow | null> {
  const rows = await activeDb()
    .select({
      id: schema.platformWhatsappIntegrations.id,
      providerId: schema.platformWhatsappIntegrations.providerId,
      accountId: schema.platformWhatsappIntegrations.accountId,
      phoneNumberId: schema.platformWhatsappIntegrations.phoneNumberId,
      senderId: schema.platformWhatsappIntegrations.senderId,
      apiBaseUrl: schema.platformWhatsappIntegrations.apiBaseUrl,
      accountSecret: schema.platformWhatsappIntegrations.accountSecret,
      connected: schema.platformWhatsappIntegrations.connected,
      hasCredentials: schema.platformWhatsappIntegrations.hasCredentials,
      lastTestAt: schema.platformWhatsappIntegrations.lastTestAt,
      lastTestOk: schema.platformWhatsappIntegrations.lastTestOk,
      lastError: schema.platformWhatsappIntegrations.lastError,
      updatedAt: schema.platformWhatsappIntegrations.updatedAt,
    })
    .from(schema.platformWhatsappIntegrations)
    .where(eq(schema.platformWhatsappIntegrations.id, SINGLETON_ID))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertPlatformWhatsappIntegrationConfigRow(
  config: WhatsappIntegrationConfig,
): Promise<void> {
  await activeDb()
    .insert(schema.platformWhatsappIntegrations)
    .values({
      id: SINGLETON_ID,
      providerId: config.providerId,
      accountId: config.accountId,
      phoneNumberId: config.phoneNumberId ?? null,
      senderId: config.senderId,
      apiBaseUrl: config.apiBaseUrl ?? null,
      connected: config.connected,
      hasCredentials: config.hasCredentials,
      lastTestAt: config.lastTestAt ? new Date(config.lastTestAt) : null,
      lastTestOk: config.lastTestOk ?? null,
      lastError: config.lastError ?? null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.platformWhatsappIntegrations.id,
      set: {
        providerId: config.providerId,
        accountId: config.accountId,
        phoneNumberId: config.phoneNumberId ?? null,
        senderId: config.senderId,
        apiBaseUrl: config.apiBaseUrl ?? null,
        connected: config.connected,
        hasCredentials: config.hasCredentials,
        lastTestAt: config.lastTestAt ? new Date(config.lastTestAt) : null,
        lastTestOk: config.lastTestOk ?? null,
        lastError: config.lastError ?? null,
        updatedAt: new Date(),
      },
    });
}

export async function upsertPlatformWhatsappIntegrationSecretsRow(
  secrets: WhatsappIntegrationSecrets,
): Promise<void> {
  await activeDb()
    .insert(schema.platformWhatsappIntegrations)
    .values({
      id: SINGLETON_ID,
      providerId: DEFAULT_WHATSAPP_INTEGRATION.providerId,
      accountSecret: secrets.accountSecret,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.platformWhatsappIntegrations.id,
      set: {
        accountSecret: secrets.accountSecret,
        updatedAt: new Date(),
      },
    });
}
