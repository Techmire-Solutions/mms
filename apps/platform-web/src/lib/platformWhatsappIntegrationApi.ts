import type { WhatsappIntegrationConfig } from "@mms/contracts";
import { apiJson } from "@mms/fe-core/api/client";

export async function fetchPlatformWhatsappIntegration(
  signal?: AbortSignal,
): Promise<WhatsappIntegrationConfig | null> {
  try {
    return await apiJson<WhatsappIntegrationConfig>(
      "/api/platform/whatsapp/integration",
      signal ? { signal } : undefined,
    );
  } catch {
    return null;
  }
}

export type SavePlatformWhatsappIntegrationInput = WhatsappIntegrationConfig & {
  accountSecret?: string;
};

function toPlatformWhatsappIntegrationWriteBody(payload: SavePlatformWhatsappIntegrationInput) {
  const body: Record<string, unknown> = {
    providerId: payload.providerId,
    senderId: payload.senderId,
  };
  if (payload.accountId !== undefined) body.accountId = payload.accountId;
  if (payload.phoneNumberId !== undefined) body.phoneNumberId = payload.phoneNumberId;
  if (payload.apiBaseUrl !== undefined) body.apiBaseUrl = payload.apiBaseUrl;
  if (payload.accountSecret?.trim()) body.accountSecret = payload.accountSecret.trim();
  return body;
}

export async function savePlatformWhatsappIntegration(
  payload: SavePlatformWhatsappIntegrationInput,
): Promise<WhatsappIntegrationConfig> {
  return apiJson<WhatsappIntegrationConfig>("/api/platform/whatsapp/integration", {
    method: "PUT",
    body: JSON.stringify(toPlatformWhatsappIntegrationWriteBody(payload)),
  });
}

export async function testPlatformWhatsappIntegration(
  testPhone: string,
): Promise<WhatsappIntegrationConfig> {
  const response = await apiJson<{ config: WhatsappIntegrationConfig }>(
    "/api/platform/whatsapp/integration/test",
    {
      method: "POST",
      body: JSON.stringify({ testPhone }),
    },
  );
  return response.config;
}
