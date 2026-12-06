import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlatformMessagingPreferences } from "@/platform/features/messaging/components/PlatformMessagingPreferences";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  canSettings: true,
  isLoading: false,
  isError: false,
  settings: {
    emailNotifications: true,
    smsNotifications: false,
    whatsAppNotifications: false,
  },
  mutateAsync: vi.fn().mockResolvedValue({}),
  refetch: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/lib/notify", () => ({
  notify: {
    success: mocks.notifySuccess,
    error: mocks.notifyError,
  },
}));

vi.mock("@/platform/hooks/usePlatformPermissions", () => ({
  usePlatformPermissions: () => ({ canSettings: mocks.canSettings }),
}));

vi.mock("@/platform/features/settings/hooks/usePlatformSettings", () => ({
  usePlatformSettingsQuery: () => ({
    data: mocks.settings,
    isLoading: mocks.isLoading,
    isError: mocks.isError,
    refetch: mocks.refetch,
  }),
  useUpdatePlatformSettings: () => ({
    mutateAsync: mocks.mutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/platform/features/messaging/hooks/usePlatformGatewaysStatus", () => ({
  PLATFORM_EMAIL_INTEGRATION_QUERY_KEY: ["platform", "email-integration"],
  PLATFORM_SMS_INTEGRATION_QUERY_KEY: ["platform", "sms-integration"],
  PLATFORM_WHATSAPP_INTEGRATION_QUERY_KEY: ["platform", "whatsapp-integration"],
  usePlatformGatewaysStatus: () => ({
    sms: {
      isConfigured: true,
      isConnected: true,
      provider: "twilio",
      sender: "+14155552671",
      isLoading: false,
    },
    whatsapp: { isConfigured: false, isConnected: false, isLoading: false },
    email: {
      isConfigured: true,
      isConnected: false,
      provider: "gmail",
      sender: "ops@mms.org",
      isLoading: false,
    },
    isLoading: false,
  }),
}));

vi.mock("@mms/mod-messaging/frontend/components/IntegrationPanels/SmsIntegrationPanel", () => ({
  SmsIntegrationPanel: () => <div data-testid="platform-sms-panel">SMS Panel</div>,
}));

vi.mock("@mms/mod-messaging/frontend/components/IntegrationPanels/EmailIntegrationPanel", () => ({
  EmailIntegrationPanel: () => <div data-testid="platform-email-panel">Email Panel</div>,
}));

vi.mock("@/components/app/IntegrationPanels/WhatsappIntegrationPanel", () => ({
  WhatsappIntegrationPanel: () => <div data-testid="platform-whatsapp-panel">WhatsApp Panel</div>,
}));

describe("PlatformMessagingPreferences", () => {
  const roots: Root[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      act(() => root.unmount());
    }
    document.body.innerHTML = "";
    mocks.canSettings = true;
    mocks.isLoading = false;
    mocks.isError = false;
    mocks.settings = {
      emailNotifications: true,
      smsNotifications: false,
      whatsAppNotifications: false,
    };
    mocks.mutateAsync.mockReset();
    mocks.mutateAsync.mockResolvedValue({});
    mocks.notifySuccess.mockReset();
    mocks.notifyError.mockReset();
  });

  function mount() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <QueryClientProvider client={client}>
          <PlatformMessagingPreferences />
        </QueryClientProvider>,
      );
    });
    return container;
  }

  it("renders 3 gateway cards, active badges, and toggles channel via platform settings mutation", async () => {
    const container = mount();
    expect(container.textContent).toContain("messaging.gateways.title");
    expect(container.textContent).toContain("messaging.channel.sms");
    expect(container.textContent).toContain("messaging.channel.whatsapp");
    expect(container.textContent).toContain("messaging.channel.email");
    expect(container.querySelector('[data-testid="platform-sms-panel"]')).not.toBeNull();

    const smsToggle = container.querySelector<HTMLButtonElement>("#platform-delivery-toggle-sms");
    expect(smsToggle).not.toBeNull();

    await act(async () => {
      smsToggle?.click();
    });

    expect(mocks.mutateAsync).toHaveBeenCalledWith({ smsNotifications: true });
    expect(mocks.notifySuccess).toHaveBeenCalledWith("settings.savedBadge");
  });

  it("renders read-only notice and disables toggles when canSettings is false", () => {
    mocks.canSettings = false;
    const container = mount();
    expect(container.textContent).toContain("messaging.setup.readOnly");
    const smsToggle = container.querySelector<HTMLButtonElement>("#platform-delivery-toggle-sms");
    expect(smsToggle?.disabled).toBe(true);
  });

  it("renders ErrorState when platform settings fail to load", () => {
    mocks.isError = true;
    const container = mount();
    expect(container.textContent).toContain("messaging.loadFailed");
    expect(container.querySelector("#platform-delivery-toggle-sms")).toBeNull();
  });
});
