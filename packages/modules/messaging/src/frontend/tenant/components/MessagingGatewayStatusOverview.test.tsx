import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MessagingGatewayStatusOverview } from "./MessagingGatewayStatusOverview";

const mockNotify = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));

const mockDbObjects = vi.hoisted(() => ({
  getGlobalSettings: vi.fn(() => ({
    emailNotifications: true,
    smsNotifications: true,
    whatsAppNotifications: false,
  })),
  saveGlobalSettingsAsync: vi.fn().mockResolvedValue({ ok: true }),
}));

const mockDbStorage = vi.hoisted(() => ({
  writeObjectLocal: vi.fn(),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: mockNotify,
}));

vi.mock("@mms/fe-core/lib/useGlobalSettings", () => ({
  useGlobalSettings: () => mockDbObjects.getGlobalSettings(),
}));

vi.mock("@mms/fe-core/lib/dbObjects", () => mockDbObjects);
vi.mock("@mms/fe-core/lib/dbObjectStorage", () => mockDbStorage);

vi.mock("./SmsIntegrationPanel", () => ({
  default: () => <div data-testid="sms-integration-panel">SMS Panel</div>,
}));

vi.mock("./WhatsAppIntegrationPanel", () => ({
  default: () => <div data-testid="whatsapp-integration-panel">WhatsApp Panel</div>,
}));

vi.mock("./EmailIntegrationPanel", () => ({
  default: () => <div data-testid="email-integration-panel">Email Panel</div>,
}));

vi.mock("../hooks/useMessagingGatewaysStatus", () => ({
  useMessagingGatewaysStatus: () => ({
    sms: {
      isConfigured: true,
      isConnected: true,
      provider: "twilio",
      sender: "+14155552671",
      lastTestOk: false,
      lastError: "Authentication failed (401)",
      isLoading: false,
    },
    whatsapp: {
      isConfigured: false,
      isConnected: false,
      provider: undefined,
      sender: undefined,
      isLoading: false,
    },
    email: {
      isConfigured: true,
      isConnected: false,
      provider: "sendgrid",
      sender: "no-reply@madrasa.org",
      isLoading: false,
    },
    isLoading: false,
    hasAnyGateway: true,
  }),
}));

describe("MessagingGatewayStatusOverview Component", () => {
  it("renders 3 gateway cards with respective statuses, provider names, and inline configuration", () => {
    const html = renderToStaticMarkup(<MessagingGatewayStatusOverview canWrite={true} />);
    expect(html).toContain("messaging.gateways.title");
    expect(html).toContain("messaging.channel.sms");
    expect(html).toContain("messaging.channel.whatsapp");
    expect(html).toContain("messaging.channel.email");

    // SMS is connected
    expect(html).toContain("messaging.gateways.connected");
    expect(html).toContain("twilio");
    expect(html).toContain("+14155552671");

    // WhatsApp is not configured
    expect(html).toContain("messaging.gateways.notConfigured");

    // Email is configured but not connected
    expect(html).toContain("messaging.gateways.configured");
    expect(html).toContain("sendgrid");
    expect(html).toContain("no-reply@madrasa.org");

    // Verify inline configure gateway buttons exist
    expect(html).toContain("messaging.gateways.configureGateway");

    // No longer links out to settings
    expect(html).not.toContain('href="/settings?tab=global"');

    // Inline integration panel for default selected channel (sms) is mounted
    expect(html).toContain('data-testid="sms-integration-panel"');
    expect(html).toContain("global.smsNotifications");
  });

  it("surfaces the last gateway error instead of implying the channel is healthy", () => {
    const html = renderToStaticMarkup(<MessagingGatewayStatusOverview canWrite={true} />);

    // The card surfaces error detail
    expect(html).toContain("messaging.gateways.lastError");
    expect(html).toContain("Authentication failed (401)");
  });

  describe("interactive channel toggles", () => {
    const roots: Root[] = [];

    afterEach(() => {
      for (const root of roots.splice(0)) {
        act(() => root.unmount());
      }
      document.body.innerHTML = "";
      mockDbObjects.getGlobalSettings.mockReset();
      mockDbObjects.getGlobalSettings.mockReturnValue({
        emailNotifications: true,
        smsNotifications: true,
        whatsAppNotifications: false,
      });
      mockDbObjects.saveGlobalSettingsAsync.mockReset();
      mockDbObjects.saveGlobalSettingsAsync.mockResolvedValue({ ok: true });
      mockDbStorage.writeObjectLocal.mockReset();
      mockNotify.success.mockReset();
      mockNotify.error.mockReset();
    });

    function mount(canWrite = true) {
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);
      roots.push(root);
      act(() => {
        root.render(<MessagingGatewayStatusOverview canWrite={canWrite} />);
      });
      return container;
    }

    it("persists channel delivery toggle via @mms/fe-core/lib/dbObjects when clicked", async () => {
      const container = mount(true);
      const smsCardToggle = container.querySelector<HTMLButtonElement>("#delivery-toggle-sms");
      expect(smsCardToggle).not.toBeNull();

      await act(async () => {
        smsCardToggle?.click();
      });

      expect(mockDbObjects.saveGlobalSettingsAsync).toHaveBeenCalledTimes(1);
      expect(mockDbObjects.saveGlobalSettingsAsync).toHaveBeenCalledWith({
        emailNotifications: true,
        smsNotifications: false,
        whatsAppNotifications: false,
      });
      expect(mockNotify.success).toHaveBeenCalledWith("settings.savedBadge");
      expect(mockNotify.error).not.toHaveBeenCalled();
    });

    it("rolls back local global_settings cache when server sync fails", async () => {
      mockDbObjects.saveGlobalSettingsAsync.mockResolvedValueOnce({ ok: false });
      const container = mount(true);
      const waCardToggle = container.querySelector<HTMLButtonElement>("#delivery-toggle-whatsapp");
      expect(waCardToggle).not.toBeNull();

      await act(async () => {
        waCardToggle?.click();
      });

      expect(mockDbStorage.writeObjectLocal).toHaveBeenCalledWith("global_settings", {
        emailNotifications: true,
        smsNotifications: true,
        whatsAppNotifications: false,
      });
      expect(mockNotify.error).toHaveBeenCalledWith("messaging.preferences.saveFailed");
    });

    it("disables all channel toggles while a save is in-flight to prevent races", async () => {
      let resolveSave!: (value: { ok: boolean }) => void;
      mockDbObjects.saveGlobalSettingsAsync.mockImplementationOnce(
        () =>
          new Promise<{ ok: boolean }>((resolve) => {
            resolveSave = resolve;
          }),
      );

      const container = mount(true);
      const smsToggle = container.querySelector<HTMLButtonElement>("#delivery-toggle-sms");
      const waToggle = container.querySelector<HTMLButtonElement>("#delivery-toggle-whatsapp");
      const emailToggle = container.querySelector<HTMLButtonElement>("#delivery-toggle-email");

      act(() => {
        smsToggle?.click();
      });

      expect(smsToggle?.disabled).toBe(true);
      expect(waToggle?.disabled).toBe(true);
      expect(emailToggle?.disabled).toBe(true);

      await act(async () => {
        resolveSave({ ok: true });
      });

      expect(smsToggle?.disabled).toBe(false);
      expect(waToggle?.disabled).toBe(false);
      expect(emailToggle?.disabled).toBe(false);
    });
  });
});
