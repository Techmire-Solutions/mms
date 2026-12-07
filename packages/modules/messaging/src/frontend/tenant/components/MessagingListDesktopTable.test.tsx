import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Message } from "@mms/contracts";
import { MessagingListDesktopTable } from "./MessagingListDesktopTable";
import { TranslationContext, type TranslationFunction } from "@mms/fe-core/i18n";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/fe-core/i18n")>();
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string, params?: Record<string, unknown>) => {
        if (key === "messaging.selectedCount") return `${params?.count ?? 0} selected`;
        return key;
      },
    }),
  };
});

describe("MessagingListDesktopTable", () => {
  let container: HTMLDivElement;
  let root: Root;

  const mockLogs: Message[] = [
    {
      id: "msg-1",
      userId: "user-1",
      category: "general",
      contactId: "contact-1",
      channel: "sms",
      body: "Welcome to MMS parent orientation",
      status: "sent",
      sentAt: "2026-09-01T12:00:00Z",
    },
    {
      id: "msg-2",
      userId: "user-1",
      category: "emergency",
      contactId: "contact-2",
      channel: "email",
      subject: "Holiday Notice",
      body: "Classes resume on Monday",
      status: "failed",
      sentAt: "2026-09-02T08:30:00Z",
    },
  ];

  const mockStatusConfig = {
    sent: { label: "Sent", variant: "success" as const, cls: "text-emerald-700" },
    failed: { label: "Failed", variant: "destructive" as const, cls: "text-rose-700" },
  };

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.clearAllMocks();
  });

  it("renders log rows, recipient names, channels, and footer counts", async () => {
    await act(async () => {
      root.render(
        <TranslationContext.Provider
          value={{
            language: "en",
            t: ((key: string) => key) as TranslationFunction,
            isLoading: false,
            dir: "ltr",
            isRtl: false,
          }}
        >
          <MessagingListDesktopTable
            logs={mockLogs}
            selectedIds={{ "msg-1": mockLogs[0] }}
            allVisibleSelected={false}
            someVisibleSelected={true}
            canWrite={true}
            logStatusConfig={mockStatusConfig}
            getRecipientName={(id) => (id === "contact-1" ? "Ahmad Khan" : "Fatima Noor")}
            getColumnWidth={() => undefined}
            isColumnVisible={() => true}
            setColumnWidth={vi.fn()}
            onToggleLog={vi.fn()}
            onToggleAllVisible={vi.fn()}
            onResendLog={vi.fn()}
          />
        </TranslationContext.Provider>,
      );
    });

    expect(container.textContent).toContain("Ahmad Khan");
    expect(container.textContent).toContain("Fatima Noor");
    expect(container.textContent).toContain("Welcome to MMS parent orientation");
    expect(container.textContent).toContain("Holiday Notice");
    expect(container.querySelector('button[aria-haspopup="menu"]')).not.toBeNull();
    expect(container.textContent).toContain("1 selected");

    // Mixed-script bodies resolve their own direction inside the table cell.
    const body = Array.from(container.querySelectorAll('[dir="auto"]')).find((node) =>
      node.textContent?.includes("Welcome to MMS parent orientation"),
    );
    expect(body).not.toBeUndefined();
  });

  it("handles row selection toggle and resend click", async () => {
    const onToggleLog = vi.fn();
    const onResendLog = vi.fn();

    await act(async () => {
      root.render(
        <TranslationContext.Provider
          value={{
            language: "en",
            t: ((key: string) => key) as TranslationFunction,
            isLoading: false,
            dir: "ltr",
            isRtl: false,
          }}
        >
          <MessagingListDesktopTable
            logs={mockLogs}
            selectedIds={{}}
            allVisibleSelected={false}
            someVisibleSelected={false}
            canWrite={true}
            logStatusConfig={mockStatusConfig}
            getRecipientName={(id) => (id === "contact-1" ? "Ahmad Khan" : "Fatima Noor")}
            getColumnWidth={() => undefined}
            isColumnVisible={() => true}
            setColumnWidth={vi.fn()}
            onToggleLog={onToggleLog}
            onToggleAllVisible={vi.fn()}
            onResendLog={onResendLog}
          />
        </TranslationContext.Provider>,
      );
    });

    const triggers = container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]');
    expect(triggers.length).toBeGreaterThan(0);
    await act(async () => {
      triggers[0].dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
      triggers[0].click();
    });
    const resendItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === "messaging.resend",
    );
    expect(resendItem).toBeDefined();
    await act(async () => {
      resendItem!.click();
    });
    expect(onResendLog).toHaveBeenCalled();
  });

  it("keeps hover-only row controls keyboard-visible and correctly labelled", async () => {
    await act(async () => {
      root.render(
        <TranslationContext.Provider
          value={{
            language: "en",
            t: ((key: string, params?: Record<string, unknown>) =>
              params?.name ? `${key}:${params.name}` : key) as TranslationFunction,
            isLoading: false,
            dir: "ltr",
            isRtl: false,
          }}
        >
          <MessagingListDesktopTable
            logs={mockLogs}
            selectedIds={{}}
            allVisibleSelected={false}
            someVisibleSelected={false}
            canWrite={false}
            logStatusConfig={mockStatusConfig}
            getRecipientName={() => "Ahmad Khan"}
            getColumnWidth={() => undefined}
            isColumnVisible={() => true}
            setColumnWidth={vi.fn()}
            onToggleLog={vi.fn()}
            onToggleAllVisible={vi.fn()}
            onResendLog={vi.fn()}
            onFilterContact={vi.fn()}
          />
        </TranslationContext.Provider>,
      );
    });

    const filterButton = container.querySelector(
      'button[aria-label="messaging.filterByContact"]',
    ) as HTMLButtonElement | null;
    expect(filterButton).not.toBeNull();
    expect(filterButton?.title).toBe("messaging.filterByContact");

    // Every hover-revealed control must also reveal itself for keyboard focus.
    const hiddenControls = Array.from(container.querySelectorAll("button")).filter((button) =>
      button.className.includes("opacity-0"),
    );
    expect(hiddenControls.length).toBeGreaterThan(0);
    for (const control of hiddenControls) {
      expect(control.className).toContain("focus-visible:opacity-100");
    }
  });

  it("exposes a real view action so read-only roles can open the drawer", async () => {
    const onViewLog = vi.fn();

    await act(async () => {
      root.render(
        <TranslationContext.Provider
          value={{
            language: "en",
            t: ((key: string) => key) as TranslationFunction,
            isLoading: false,
            dir: "ltr",
            isRtl: false,
          }}
        >
          <MessagingListDesktopTable
            logs={mockLogs}
            selectedIds={{}}
            allVisibleSelected={false}
            someVisibleSelected={false}
            canWrite={false}
            logStatusConfig={mockStatusConfig}
            getRecipientName={(id) => (id === "contact-1" ? "Ahmad Khan" : "Fatima Noor")}
            getColumnWidth={() => undefined}
            isColumnVisible={() => true}
            setColumnWidth={vi.fn()}
            onToggleLog={vi.fn()}
            onToggleAllVisible={vi.fn()}
            onResendLog={vi.fn()}
            onViewLog={onViewLog}
          />
        </TranslationContext.Provider>,
      );
    });

    const triggers = container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]');
    expect(triggers).toHaveLength(mockLogs.length);
    // No resend affordance without messaging.write.
    expect(container.textContent).not.toContain("messaging.resend");

    await act(async () => {
      triggers[0].dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
      triggers[0].click();
    });
    const viewItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === "common.details",
    );
    expect(viewItem).toBeDefined();
    await act(async () => {
      viewItem!.click();
    });
    expect(onViewLog).toHaveBeenCalledWith(mockLogs[0]);
  });

  it("keeps the first Recipient column header pinned at top-0 and inset-inline-start with z-raised and opaque bg-card matching sibling headers", async () => {
    await act(async () => {
      root.render(
        <TranslationContext.Provider
          value={{
            language: "en",
            t: ((key: string) => key) as TranslationFunction,
            isLoading: false,
            dir: "ltr",
            isRtl: false,
          }}
        >
          <MessagingListDesktopTable
            logs={mockLogs}
            selectedIds={{}}
            allVisibleSelected={false}
            someVisibleSelected={false}
            canWrite={true}
            logStatusConfig={mockStatusConfig}
            getRecipientName={(id) => (id === "contact-1" ? "Ahmad Khan" : "Fatima Noor")}
            getColumnWidth={() => undefined}
            isColumnVisible={() => true}
            setColumnWidth={vi.fn()}
            onToggleLog={vi.fn()}
            onToggleAllVisible={vi.fn()}
            onResendLog={vi.fn()}
          />
        </TranslationContext.Provider>,
      );
    });

    const recipientTh = container.querySelector('th[data-column-id="recipient"]') as HTMLElement;
    const channelTh = container.querySelector('th[data-column-id="channel"]') as HTMLElement;

    expect(recipientTh.classList.contains("sticky")).toBe(true);
    expect(recipientTh.classList.contains("top-0")).toBe(true);
    expect(recipientTh.classList.contains("z-raised")).toBe(true);
    expect(recipientTh.classList.contains("bg-card")).toBe(true);
    expect(recipientTh.style.insetInlineStart).toBe("48px");

    expect(channelTh.classList.contains("sticky")).toBe(true);
    expect(channelTh.classList.contains("top-0")).toBe(true);
    expect(channelTh.classList.contains("z-sticky")).toBe(true);
    expect(channelTh.classList.contains("bg-card")).toBe(true);
  });
});
