import type { FastifyInstance, FastifyPluginOptions, FastifyRequest } from "fastify";
import type {
  WhatsappIntegrationConfig,
  WhatsappIntegrationSecrets,
  WhatsappProviderId,
} from "@mms/contracts";
import {
  isWhatsappProviderId,
  mergeWhatsappIntegrationConfig,
  whatsappIntegrationBodySchema,
  whatsappTestBodySchema,
} from "@mms/contracts";
import {
  loadPlatformWhatsappIntegrationConfig,
  markPlatformWhatsappIntegrationTestResult,
  savePlatformWhatsappIntegrationConfig,
  savePlatformWhatsappIntegrationSecrets,
} from "../services/platformWhatsappIntegrationService.js";
import { verifyPlatformWhatsappTransport } from "../services/platformWhatsappService.js";
import {
  authenticatePlatform,
  registerIntegrationRoutes,
  requirePlatformPermission,
} from "../deps.js";
import { insertPlatformActivityLog } from "../use-cases/platformUseCases.js";

interface WhatsappIntegrationPutBody {
  providerId: string;
  accountId?: string;
  phoneNumberId?: string;
  senderId: string;
  apiBaseUrl?: string;
  accountSecret?: string;
}

interface WhatsappTestBody {
  testPhone: string;
}

export default async function platformWhatsappIntegrationRoutes(
  fastify: FastifyInstance,
  _options: FastifyPluginOptions,
): Promise<void> {
  registerIntegrationRoutes<
    WhatsappIntegrationConfig,
    WhatsappIntegrationSecrets,
    WhatsappIntegrationPutBody,
    WhatsappTestBody
  >(
    fastify,
    {
      integrationBodySchema: whatsappIntegrationBodySchema,
      testBodySchema: whatsappTestBodySchema,
      isProviderId: isWhatsappProviderId,
      unsupportedProviderMessage: "Unsupported WhatsApp provider",
      load: loadPlatformWhatsappIntegrationConfig,
      save: savePlatformWhatsappIntegrationConfig,
      saveSecrets: savePlatformWhatsappIntegrationSecrets,
      buildNext: (current: WhatsappIntegrationConfig, body: WhatsappIntegrationPutBody) =>
        mergeWhatsappIntegrationConfig({
          // Guarded by isWhatsappProviderId in the shared registry.
          providerId: body.providerId as WhatsappProviderId,
          accountId: body.accountId,
          phoneNumberId: body.phoneNumberId,
          senderId: body.senderId,
          apiBaseUrl: body.apiBaseUrl,
          connected: current.connected,
          hasCredentials: current.hasCredentials || Boolean(body.accountSecret?.trim()),
          lastTestAt: current.lastTestAt,
          lastTestOk: current.lastTestOk,
          lastError: current.lastError,
        }),
      secretFromBody: (body: WhatsappIntegrationPutBody) => body.accountSecret?.trim() || undefined,
      secretsFromSecret: (secret: string) => ({ accountSecret: secret }),
      testSend: async (_request: FastifyRequest, body: WhatsappTestBody) => {
        const result = await verifyPlatformWhatsappTransport(body.testPhone);
        return {
          sent: result.sent,
          reason: result.reason,
          markMessage: result.message,
          replyMessage: result.message,
        };
      },
      markTestResult: markPlatformWhatsappIntegrationTestResult,
      // Authorization is enforced by the platform pre-handler hooks below.
      authGate: () => true,
      testFailureMessage: "Test WhatsApp message could not be sent",
      audit: async (request: FastifyRequest, action: string, metadataMessage: string) => {
        const { platformUser } = request as FastifyRequest & {
          platformUser: { id: string; email: string };
        };
        await insertPlatformActivityLog({
          userId: platformUser.id,
          userEmail: platformUser.email,
          action,
          targetResource: "platform_whatsapp_integration",
          metadataMessage,
          ipAddress: request.ip,
        });
      },
    },
    (instance: FastifyInstance) => {
      instance.addHook("preHandler", authenticatePlatform);
      instance.addHook("preHandler", requirePlatformPermission("settings"));
    },
  );
}
