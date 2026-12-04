import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PLATFORM_SETTINGS, type PlatformMessageDto } from "@mms/contracts";

const mockRepo = vi.hoisted(() => ({
  listMessages: vi.fn(),
  send: vi.fn(),
  updateDelivery: vi.fn(),
  listContacts: vi.fn(),
  listContactsByIds: vi.fn(),
  listTemplates: vi.fn(),
  saveTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  deleteMessage: vi.fn(),
  restoreMessage: vi.fn(),
  metrics: vi.fn(),
  insertActivityLog: vi.fn(),
}));

const mockGetSettings = vi.hoisted(() => vi.fn());
const mockSendEmail = vi.hoisted(() => vi.fn());
const mockSendSms = vi.hoisted(() => vi.fn());
const mockSendWhatsApp = vi.hoisted(() => vi.fn());

vi.mock("../platform/repository/platformMessagingAdapter.js", () => ({
  platformMessagingRepository: mockRepo,
}));

vi.mock("../platform/services/platformSettingsService.js", () => ({
  getPlatformSettings: mockGetSettings,
}));

vi.mock("../platform/services/platformEmailService.js", () => ({
  sendPlatformEmail: mockSendEmail,
}));

vi.mock("../platform/services/platformSmsService.js", () => ({
  sendPlatformSms: mockSendSms,
}));

vi.mock("../platform/services/platformWhatsappService.js", () => ({
  sendPlatformWhatsApp: mockSendWhatsApp,
}));

import { platformMessagingUseCases } from "../platform/use-cases/platformMessagingUseCases.js";

const ACTOR = { id: "u-1", email: "admin@platform.test" };

function makeMessage(overrides: Partial<PlatformMessageDto> = {}): PlatformMessageDto {
  return {
    id: "msg-1",
    channel: "email",
    subject: "Welcome {first_name}",
    body: "Hello {name} from {madrasa_name}",
    status: "sending",
    recipientSnapshot: [],
    scheduledAt: null,
    sentAt: null,
    deletedAt: null,
    createdAt: "2026-04-01T10:00:00.000Z",
    updatedAt: "2026-04-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("platformMessagingUseCases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: true,
      smsNotifications: true,
      whatsAppNotifications: true,
    });
    mockRepo.insertActivityLog.mockResolvedValue(undefined);
  });

  it("dispatches personalized emails via sendPlatformEmail and records per-recipient outcomes", async () => {
    mockRepo.listContactsByIds.mockResolvedValue([
      { id: "c-1", name: "Amina Khan", email: "amina@example.com", phone: "+923001112222" },
      { id: "c-2", name: "Bilal Ahmed", email: "bilal@example.com", phone: null },
    ]);
    mockRepo.send.mockResolvedValue(makeMessage());
    mockSendEmail
      .mockResolvedValueOnce({ sent: true })
      .mockResolvedValueOnce({ sent: false, reason: "transport_error", message: "Mailbox full" });
    mockRepo.updateDelivery.mockImplementation(async (_id, update) =>
      makeMessage({
        status: update.status,
        sentAt: update.sentAt?.toISOString() ?? null,
        recipientSnapshot: update.recipientSnapshot,
      }),
    );

    const result = await platformMessagingUseCases.send(ACTOR, {
      channel: "email",
      subject: "Welcome {first_name}",
      body: "Hello {name} from {madrasa_name}",
      contactIds: ["c-1", "c-1", "c-2"],
    });

    expect(mockRepo.listContactsByIds).toHaveBeenCalledWith(["c-1", "c-2"]);
    expect(mockRepo.listContacts).not.toHaveBeenCalled();
    expect(mockSendEmail).toHaveBeenCalledTimes(2);
    expect(mockSendEmail).toHaveBeenNthCalledWith(1, {
      to: "amina@example.com",
      subject: "Welcome Amina",
      text: "Hello Amina Khan from MMS Platform",
    });
    expect(result.status).toBe("sent");
    expect(result.sentAt).not.toBeNull();
    expect(result.recipientSnapshot).toEqual([
      {
        contactId: "c-1",
        name: "Amina Khan",
        channel: "email",
        address: "amina@example.com",
        status: "sent",
        error: null,
      },
      {
        contactId: "c-2",
        name: "Bilal Ahmed",
        channel: "email",
        address: "bilal@example.com",
        status: "failed",
        error: "Mailbox full",
      },
    ]);
    expect(mockRepo.insertActivityLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "platform_message.send",
        metadataMessage: "1/2 recipient(s) delivered via email (sent)",
      }),
    );
  });

  it("marks message failed when all SMS dispatches fail", async () => {
    mockRepo.listContactsByIds.mockResolvedValue([
      { id: "c-1", name: "Zaid", email: null, phone: "+923001112222" },
    ]);
    mockRepo.send.mockResolvedValue(makeMessage({ channel: "sms", subject: null }));
    mockSendSms.mockResolvedValue({ sent: false, reason: "not_configured" });
    mockRepo.updateDelivery.mockImplementation(async (_id, update) =>
      makeMessage({
        channel: "sms",
        subject: null,
        status: update.status,
        sentAt: update.sentAt?.toISOString() ?? null,
        recipientSnapshot: update.recipientSnapshot,
      }),
    );

    const result = await platformMessagingUseCases.send(ACTOR, {
      channel: "sms",
      body: "Hi {name}",
      contactIds: ["c-1"],
    });

    expect(mockSendSms).toHaveBeenCalledWith({ to: "+923001112222", body: "Hi Zaid" });
    expect(result.status).toBe("failed");
    expect(result.sentAt).toBeNull();
    expect(result.recipientSnapshot[0]?.error).toBe("not_configured");
  });

  it("rejects send with 422 when channel is disabled in platform settings", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: false,
    });

    await expect(
      platformMessagingUseCases.send(ACTOR, {
        channel: "email",
        subject: "Test",
        body: "Hello",
        contactIds: ["c-1"],
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
    expect(mockRepo.send).not.toHaveBeenCalled();
  });

  it("dispatches personalized WhatsApp messages via sendPlatformWhatsApp", async () => {
    mockRepo.listContactsByIds.mockResolvedValue([
      { id: "c-1", name: "Zaid", email: null, phone: "+923001112222" },
    ]);
    mockRepo.send.mockResolvedValue(makeMessage({ channel: "whatsapp", subject: null }));
    mockSendWhatsApp.mockResolvedValue({ sent: true, providerMessageId: "wamid.123" });
    mockRepo.updateDelivery.mockImplementation(async (_id, update) =>
      makeMessage({
        channel: "whatsapp",
        subject: null,
        status: update.status,
        sentAt: update.sentAt?.toISOString() ?? null,
        recipientSnapshot: update.recipientSnapshot,
      }),
    );

    const result = await platformMessagingUseCases.send(ACTOR, {
      channel: "whatsapp",
      body: "Salaam {name}",
      contactIds: ["c-1"],
    });

    expect(mockSendWhatsApp).toHaveBeenCalledWith({
      to: "+923001112222",
      body: "Salaam Zaid",
    });
    expect(result.status).toBe("sent");
    expect(result.recipientSnapshot[0]?.status).toBe("sent");
  });

  it("rejects whatsapp sends with 422 when whatsAppNotifications is disabled", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      whatsAppNotifications: false,
    });

    await expect(
      platformMessagingUseCases.send(ACTOR, {
        channel: "whatsapp",
        body: "Hello",
        contactIds: ["c-1"],
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  it("rejects unknown personalization tokens before inserting or dispatching", async () => {
    await expect(
      platformMessagingUseCases.send(ACTOR, {
        channel: "email",
        subject: "Notice",
        body: "Hello {unknown_field}",
        contactIds: ["c-1"],
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
    expect(mockRepo.listContactsByIds).not.toHaveBeenCalled();
  });

  it("awaits saveTemplate before logging activity and skips activity log on error", async () => {
    mockRepo.saveTemplate.mockRejectedValueOnce(new Error("db failure"));

    await expect(
      platformMessagingUseCases.saveTemplate(ACTOR, "tpl-1", {
        name: "Welcome",
        channel: "email",
        subject: "Hi",
        body: "Hello {name}",
      }),
    ).rejects.toThrow("db failure");

    expect(mockRepo.insertActivityLog).not.toHaveBeenCalled();
  });
});
