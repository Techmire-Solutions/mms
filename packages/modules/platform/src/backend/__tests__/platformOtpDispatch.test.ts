import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PLATFORM_SETTINGS } from "@mms/contracts";

const mockGetSettings = vi.hoisted(() => vi.fn());
const mockSendSms = vi.hoisted(() => vi.fn());
const mockSendWhatsApp = vi.hoisted(() => vi.fn());
const mockDispatchEmail = vi.hoisted(() => vi.fn());

vi.mock("../platform/services/platformSettingsService.js", () => ({
  getPlatformSettings: mockGetSettings,
}));

vi.mock("../platform/services/platformSmsService.js", () => ({
  sendPlatformSms: mockSendSms,
}));

vi.mock("../platform/services/platformWhatsappService.js", () => ({
  sendPlatformWhatsApp: mockSendWhatsApp,
}));

vi.mock("../platform/services/platformOtpService.js", () => ({
  dispatchPlatformOtp: mockDispatchEmail,
}));

import { dispatchPlatformOtpAcrossChannels } from "../platform/services/platformOtpDispatch.js";

const BASE_INPUT = {
  email: "operator@platform.test",
  phone: "+923001112222",
  code: "123456",
  ttlMinutes: 10,
  logLabel: "platform-2fa",
  smsBody: "Your code is 123456",
  smsFailWarnMessage: "Platform 2FA SMS failed",
  emailSubject: "Your verification code",
  emailBodyLines: ["Use code 123456"],
};

describe("dispatchPlatformOtpAcrossChannels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendSms.mockResolvedValue({ sent: true });
    mockSendWhatsApp.mockResolvedValue({ sent: true });
    mockDispatchEmail.mockResolvedValue({ sent: true });
  });

  it("dispatches SMS, WhatsApp, and email when channel resolves to 'all'", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: true,
      smsNotifications: true,
      whatsAppNotifications: true,
    });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendSms).toHaveBeenCalledTimes(1);
    expect(mockSendWhatsApp).toHaveBeenCalledTimes(1);
    expect(mockDispatchEmail).toHaveBeenCalledTimes(1);
    expect(result.sent).toBe(true);
  });

  it("dispatches both SMS and email when channel resolves to 'both'", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: true,
      smsNotifications: true,
      whatsAppNotifications: false,
    });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendSms).toHaveBeenCalledTimes(1);
    expect(mockDispatchEmail).toHaveBeenCalledTimes(1);
    expect(result.sent).toBe(true);
  });

  it("dispatches only email when only emailNotifications is enabled", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: true,
      smsNotifications: false,
      whatsAppNotifications: false,
    });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendSms).not.toHaveBeenCalled();
    expect(mockDispatchEmail).toHaveBeenCalledTimes(1);
    expect(result.sent).toBe(true);
  });

  it("dispatches SMS and skips email when only smsNotifications is enabled and SMS succeeds", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: false,
      smsNotifications: true,
      whatsAppNotifications: false,
    });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendSms).toHaveBeenCalledTimes(1);
    expect(mockDispatchEmail).not.toHaveBeenCalled();
    expect(result.sent).toBe(true);
  });

  it("falls back to email when only smsNotifications is enabled and SMS fails", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: false,
      smsNotifications: true,
      whatsAppNotifications: false,
    });
    mockSendSms.mockResolvedValue({ sent: false, reason: "not_configured" });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendSms).toHaveBeenCalledTimes(1);
    expect(mockDispatchEmail).toHaveBeenCalledTimes(1);
    expect(result.sent).toBe(true);
  });

  it("dispatches WhatsApp and skips email when only whatsAppNotifications is enabled and WhatsApp succeeds", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: false,
      smsNotifications: false,
      whatsAppNotifications: true,
    });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendSms).not.toHaveBeenCalled();
    expect(mockSendWhatsApp).toHaveBeenCalledTimes(1);
    expect(mockDispatchEmail).not.toHaveBeenCalled();
    expect(result.sent).toBe(true);
  });

  it("falls back to email when only whatsAppNotifications is enabled and WhatsApp fails", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: false,
      smsNotifications: false,
      whatsAppNotifications: true,
    });
    mockSendWhatsApp.mockResolvedValue({ sent: false, reason: "not_configured" });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendWhatsApp).toHaveBeenCalledTimes(1);
    expect(mockDispatchEmail).toHaveBeenCalledTimes(1);
    expect(result.sent).toBe(true);
  });

  it("falls back to email when all channels are disabled ('none')", async () => {
    mockGetSettings.mockReturnValue({
      ...DEFAULT_PLATFORM_SETTINGS,
      emailNotifications: false,
      smsNotifications: false,
      whatsAppNotifications: false,
    });

    const result = await dispatchPlatformOtpAcrossChannels(BASE_INPUT);

    expect(mockSendSms).not.toHaveBeenCalled();
    expect(mockDispatchEmail).toHaveBeenCalledTimes(1);
    expect(result.sent).toBe(true);
  });
});
