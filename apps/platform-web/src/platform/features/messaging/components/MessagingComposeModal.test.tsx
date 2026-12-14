import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockContacts = vi.hoisted(() => vi.fn());
const mockTemplates = vi.hoisted(() => vi.fn());
const mockSettings = vi.hoisted(() => vi.fn());

vi.mock("@/platform/features/contacts/hooks/usePlatformContacts", () => ({
  usePlatformContacts: mockContacts,
}));

vi.mock("@/platform/features/messaging/hooks/usePlatformMessaging", () => ({
  usePlatformMessageTemplates: mockTemplates,
}));

vi.mock("@/platform/features/settings/hooks/usePlatformSettings", () => ({
  usePlatformSettingsQuery: mockSettings,
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

import { MessagingComposeModal } from "./MessagingComposeModal";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(element: React.ReactElement): void {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(element);
  });
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("MessagingComposeModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockContacts.mockReturnValue({
      data: [
        { id: "c-1", name: "Amina Khan", email: "amina@example.com", phone: "+923001112222" },
        { id: "c-2", name: "Phone Only", email: null, phone: "+923009998888" },
      ],
    });
    mockTemplates.mockReturnValue({
      data: [
        {
          id: "tpl-1",
          name: "Welcome Email",
          channel: "email",
          subject: "Welcome {first_name}",
          body: "Hello {name}",
          createdAt: "2026-04-01T00:00:00.000Z",
          updatedAt: "2026-04-01T00:00:00.000Z",
        },
      ],
    });
    mockSettings.mockReturnValue({
      data: {
        emailNotifications: true,
        smsNotifications: true,
        whatsAppNotifications: true,
      },
    });
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  it("renders a textarea body, disables contacts without email, and submits selected recipients", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    mount(<MessagingComposeModal saving={false} onClose={vi.fn()} onSend={onSend} />);

    const bodyInput = document.getElementById("m-body") as HTMLTextAreaElement | null;
    expect(bodyInput?.tagName).toBe("TEXTAREA");

    const phoneOnlyCheckbox = document.getElementById(
      "m-recipient-c-2",
    ) as HTMLButtonElement | null;
    expect(phoneOnlyCheckbox?.disabled).toBe(true);

    const aminaCheckbox = document.getElementById("m-recipient-c-1") as HTMLButtonElement | null;
    expect(aminaCheckbox?.disabled).toBe(false);

    const subjectInput = document.getElementById("m-subject") as HTMLInputElement;
    act(() => {
      setNativeValue(subjectInput, "Announcement");
      setNativeValue(bodyInput!, "Hello {name}");
      aminaCheckbox?.click();
    });

    const buttons = Array.from(document.querySelectorAll("button"));
    const sendButton = buttons.find((b) => b.textContent?.includes("platform.messaging.send"));
    expect(sendButton).toBeDefined();
    expect(sendButton?.disabled).toBe(false);

    await act(async () => {
      sendButton?.click();
    });

    expect(onSend).toHaveBeenCalledWith({
      channel: "email",
      subject: "Announcement",
      body: "Hello {name}",
      contactIds: ["c-1"],
    });
  });

  it("shows disabled channel warning and disables send when email notifications are off", () => {
    mockSettings.mockReturnValue({
      data: {
        emailNotifications: false,
        smsNotifications: true,
        whatsAppNotifications: true,
      },
    });

    mount(<MessagingComposeModal saving={false} onClose={vi.fn()} onSend={vi.fn()} />);

    expect(document.body.textContent).toContain("platform.messaging.channelDisabledWarning");
    const buttons = Array.from(document.querySelectorAll("button"));
    const sendButton = buttons.find((b) => b.textContent?.includes("platform.messaging.send"));
    expect(sendButton?.disabled).toBe(true);
  });

  it("shows a loading state and keeps send disabled while contacts load", () => {
    mockContacts.mockReturnValue({
      data: [],
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    });
    mount(<MessagingComposeModal saving={false} onClose={vi.fn()} onSend={vi.fn()} />);

    expect(document.body.textContent).toContain("common.loading");
    const send = Array.from(document.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("platform.messaging.send"),
    );
    expect(send?.disabled).toBe(true);
  });

  it("shows a retryable contact-load error and keeps send disabled", () => {
    mockContacts.mockReturnValue({
      data: [],
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    });
    mount(<MessagingComposeModal saving={false} onClose={vi.fn()} onSend={vi.fn()} />);

    expect(document.body.textContent).toContain("platform.contacts.loadFailed");
    expect(document.body.textContent).toContain("common.tryAgain");
    const send = Array.from(document.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("platform.messaging.send"),
    );
    expect(send?.disabled).toBe(true);
  });

  it("shows the send failure banner and stays open when onSend rejects", async () => {
    const onClose = vi.fn();
    const onSend = vi.fn().mockRejectedValue(new Error("gateway down"));
    mount(<MessagingComposeModal saving={false} onClose={onClose} onSend={onSend} />);

    const bodyInput = document.getElementById("m-body") as HTMLTextAreaElement;
    const subjectInput = document.getElementById("m-subject") as HTMLInputElement;
    const aminaCheckbox = document.getElementById("m-recipient-c-1") as HTMLButtonElement;
    act(() => {
      setNativeValue(subjectInput, "Announcement");
      setNativeValue(bodyInput, "Hello");
      aminaCheckbox.click();
    });

    const send = Array.from(document.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("platform.messaging.send"),
    );
    await act(async () => {
      send?.click();
    });

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("platform.messaging.status.failed");
    expect(onClose).not.toHaveBeenCalled();
  });
});
