import { HttpDomainError } from "@mms/be-core/http/errors";
import {
  findUnknownPersonalizationTokens,
  personalizeMessage,
  type PlatformMessageRecipient,
} from "@mms/contracts";
import { platformMessagingRepository } from "../repository/platformMessagingAdapter.js";
import { getPlatformSettings } from "../services/platformSettingsService.js";
import { sendPlatformEmail } from "../services/platformEmailService.js";
import { sendPlatformSms } from "../services/platformSmsService.js";
import { sendPlatformWhatsApp } from "../services/platformWhatsappService.js";

export interface PlatformMessagingUseCases {
  listMessages(input: {
    channel?: string;
    status?: string;
    limit: number;
    offset: number;
    includeDeleted?: boolean;
  }): ReturnType<typeof platformMessagingRepository.listMessages>;
  send(
    actor: { id: string; email: string },
    input: {
      channel: "sms" | "whatsapp" | "email";
      subject?: string | null;
      body: string;
      contactIds: string[];
      scheduledAt?: string | null;
    },
  ): ReturnType<typeof platformMessagingRepository.send>;
  listTemplates(): ReturnType<typeof platformMessagingRepository.listTemplates>;
  saveTemplate(
    actor: { id: string; email: string },
    id: string,
    input: Parameters<typeof platformMessagingRepository.saveTemplate>[1],
  ): ReturnType<typeof platformMessagingRepository.saveTemplate>;
  deleteTemplate(actor: { id: string; email: string }, id: string): Promise<void>;
  deleteMessage(actor: { id: string; email: string }, id: string): Promise<void>;
  restoreMessage(actor: { id: string; email: string }, id: string): Promise<void>;
  metrics(): ReturnType<typeof platformMessagingRepository.metrics>;
}

function assertChannelEnabled(channel: "sms" | "whatsapp" | "email"): void {
  const settings = getPlatformSettings();
  if (channel === "email" && !settings.emailNotifications) {
    throw new HttpDomainError(
      422,
      "validation_error",
      "Email notifications are disabled in Platform Messaging Preferences",
    );
  }
  if (channel === "sms" && !settings.smsNotifications) {
    throw new HttpDomainError(
      422,
      "validation_error",
      "SMS notifications are disabled in Platform Messaging Preferences",
    );
  }
  if (channel === "whatsapp" && !settings.whatsAppNotifications) {
    throw new HttpDomainError(
      422,
      "validation_error",
      "WhatsApp notifications are disabled in Platform Messaging Preferences",
    );
  }
}

function assertValidPersonalizationTokens(subject: string | null | undefined, body: string): void {
  const unknown = [
    ...new Set([
      ...findUnknownPersonalizationTokens(body),
      ...(subject ? findUnknownPersonalizationTokens(subject) : []),
    ]),
  ];
  if (unknown.length > 0) {
    throw new HttpDomainError(
      422,
      "validation_error",
      `Unknown personalization token(s): ${unknown.map((token) => `{${token}}`).join(", ")}`,
    );
  }
}

async function dispatchToRecipient(params: {
  channel: "sms" | "whatsapp" | "email";
  recipient: PlatformMessageRecipient;
  contact: { name: string; email: string | null; phone: string | null };
  subject: string | null;
  body: string;
  platformName: string;
}): Promise<PlatformMessageRecipient> {
  const { channel, recipient, contact, subject, body, platformName } = params;
  const recipientCtx = {
    name: contact.name,
    email: contact.email ?? undefined,
    phone: contact.phone ?? undefined,
  };
  const personalizedBody = personalizeMessage(body, recipientCtx, { madrasaName: platformName });
  try {
    if (channel === "email") {
      const personalizedSubject = personalizeMessage(subject ?? "", recipientCtx, {
        madrasaName: platformName,
      });
      const result = await sendPlatformEmail({
        to: recipient.address,
        subject: personalizedSubject,
        text: personalizedBody,
      });
      return result.sent
        ? { ...recipient, status: "sent", error: null }
        : {
            ...recipient,
            status: "failed",
            error: result.message || result.reason || "Email delivery failed",
          };
    }

    if (channel === "whatsapp") {
      const result = await sendPlatformWhatsApp({
        to: recipient.address,
        body: personalizedBody,
      });
      return result.sent
        ? { ...recipient, status: "sent", error: null }
        : {
            ...recipient,
            status: "failed",
            error: result.message || result.reason || "WhatsApp delivery failed",
          };
    }

    const result = await sendPlatformSms({
      to: recipient.address,
      body: personalizedBody,
    });
    return result.sent
      ? { ...recipient, status: "sent", error: null }
      : {
          ...recipient,
          status: "failed",
          error: result.message || result.reason || "SMS delivery failed",
        };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Delivery failed";
    return { ...recipient, status: "failed", error: message };
  }
}

async function sendMessage(
  actor: { id: string; email: string },
  input: {
    channel: "sms" | "whatsapp" | "email";
    subject?: string | null;
    body: string;
    contactIds: string[];
    scheduledAt?: string | null;
  },
) {
  assertChannelEnabled(input.channel);
  if (input.channel === "email" && !input.subject?.trim()) {
    throw new HttpDomainError(422, "validation_error", "Subject is required for email messages");
  }
  assertValidPersonalizationTokens(input.subject, input.body);

  const uniqueContactIds = [...new Set(input.contactIds)];
  const contacts = await platformMessagingRepository.listContactsByIds(uniqueContactIds);
  const byId = new Map(contacts.map((contact) => [contact.id, contact]));

  const targets = uniqueContactIds.flatMap((id) => {
    const contact = byId.get(id);
    if (!contact) return [];
    const address = input.channel === "email" ? contact.email?.trim() : contact.phone?.trim();
    if (!address) return [];
    const recipient: PlatformMessageRecipient = {
      contactId: contact.id,
      name: contact.name,
      channel: input.channel,
      address,
    };
    return [{ recipient, contact }];
  });

  if (targets.length === 0) {
    throw new HttpDomainError(422, "validation_error", "No reachable recipients for the channel");
  }

  const message = await platformMessagingRepository.send({
    channel: input.channel,
    subject: input.subject ?? null,
    body: input.body,
    status: "sending",
    recipientSnapshot: targets.map((t) => t.recipient),
    scheduledAt: input.scheduledAt ?? null,
  });

  const platformName = "MMS Platform";
  const results: PlatformMessageRecipient[] = [];
  for (const target of targets) {
    results.push(
      await dispatchToRecipient({
        channel: input.channel,
        recipient: target.recipient,
        contact: target.contact,
        subject: input.subject ?? null,
        body: input.body,
        platformName,
      }),
    );
  }

  const sentCount = results.filter((r) => r.status === "sent").length;
  const finalStatus = sentCount > 0 ? "sent" : "failed";
  const updated = await platformMessagingRepository.updateDelivery(message.id, {
    status: finalStatus,
    sentAt: sentCount > 0 ? new Date() : null,
    recipientSnapshot: results,
  });

  await platformMessagingRepository.insertActivityLog({
    userId: actor.id,
    userEmail: actor.email,
    action: "platform_message.send",
    targetResource: "platform_messages",
    targetId: updated.id,
    metadataMessage: `${sentCount}/${results.length} recipient(s) delivered via ${input.channel} (${finalStatus})`,
  });

  return updated;
}

async function saveTemplate(
  actor: { id: string; email: string },
  id: string,
  input: Parameters<typeof platformMessagingRepository.saveTemplate>[1],
) {
  assertValidPersonalizationTokens(input.subject, input.body);
  const saved = await platformMessagingRepository.saveTemplate(id, input);
  await platformMessagingRepository.insertActivityLog({
    userId: actor.id,
    userEmail: actor.email,
    action: "platform_message_template.save",
    targetResource: "platform_message_templates",
    targetId: id,
  });
  return saved;
}

async function deleteMessage(actor: { id: string; email: string }, id: string): Promise<void> {
  if (!(await platformMessagingRepository.deleteMessage(id))) {
    throw new HttpDomainError(404, "not_found", "Platform message not found");
  }
  await platformMessagingRepository.insertActivityLog({
    userId: actor.id,
    userEmail: actor.email,
    action: "platform_message.delete",
    targetResource: "platform_messages",
    targetId: id,
  });
}

async function restoreMessage(actor: { id: string; email: string }, id: string): Promise<void> {
  if (!(await platformMessagingRepository.restoreMessage(id))) {
    throw new HttpDomainError(404, "not_found", "Platform message not found");
  }
  await platformMessagingRepository.insertActivityLog({
    userId: actor.id,
    userEmail: actor.email,
    action: "platform_message.restore",
    targetResource: "platform_messages",
    targetId: id,
  });
}

async function deleteTemplate(actor: { id: string; email: string }, id: string): Promise<void> {
  if (!(await platformMessagingRepository.deleteTemplate(id))) {
    throw new HttpDomainError(404, "not_found", "Message template not found");
  }
  await platformMessagingRepository.insertActivityLog({
    userId: actor.id,
    userEmail: actor.email,
    action: "platform_message_template.delete",
    targetResource: "platform_message_templates",
    targetId: id,
  });
}

export const platformMessagingUseCases: PlatformMessagingUseCases = {
  listMessages: (input) => platformMessagingRepository.listMessages(input),
  send: sendMessage,
  listTemplates: () => platformMessagingRepository.listTemplates(),
  saveTemplate,
  deleteTemplate,
  deleteMessage,
  restoreMessage,
  metrics: () => platformMessagingRepository.metrics(),
};
