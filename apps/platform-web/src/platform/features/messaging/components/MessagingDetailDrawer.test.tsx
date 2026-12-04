import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PlatformMessageDto } from "@mms/contracts";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { MessagingDetailDrawer } from "./MessagingDetailDrawer";

const SAMPLE_MESSAGE: PlatformMessageDto = {
  id: "msg-1",
  channel: "email",
  subject: "System Maintenance",
  body: "Scheduled maintenance tonight.",
  status: "sent",
  recipientSnapshot: [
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
      error: "SMTP 550 mailbox unavailable",
    },
  ],
  scheduledAt: null,
  sentAt: "2026-04-01T12:00:00.000Z",
  deletedAt: null,
  createdAt: "2026-04-01T11:59:00.000Z",
  updatedAt: "2026-04-01T12:00:00.000Z",
};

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

describe("MessagingDetailDrawer", () => {
  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  it("renders per-recipient delivery details and calls onDelete for active messages", () => {
    const onDelete = vi.fn();
    mount(<MessagingDetailDrawer message={SAMPLE_MESSAGE} onClose={vi.fn()} onDelete={onDelete} />);

    const text = document.body.textContent ?? "";
    expect(text).toContain("Amina Khan");
    expect(text).toContain("amina@example.com");
    expect(text).toContain("Bilal Ahmed");
    expect(text).toContain("SMTP 550 mailbox unavailable");

    const deleteButton = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("common.delete"),
    );
    expect(deleteButton).toBeDefined();
    act(() => {
      deleteButton?.click();
    });
    expect(onDelete).toHaveBeenCalledWith("msg-1");
  });

  it("renders Restore action instead of Delete when viewingDeleted is true", () => {
    const onRestore = vi.fn();
    mount(
      <MessagingDetailDrawer
        message={SAMPLE_MESSAGE}
        viewingDeleted
        onClose={vi.fn()}
        onDelete={vi.fn()}
        onRestore={onRestore}
      />,
    );

    const buttons = Array.from(document.querySelectorAll("button"));
    expect(buttons.find((b) => b.textContent?.includes("common.delete"))).toBeUndefined();

    const restoreButton = buttons.find((b) => b.textContent?.includes("common.restore"));
    expect(restoreButton).toBeDefined();
    act(() => {
      restoreButton?.click();
    });
    expect(onRestore).toHaveBeenCalledWith("msg-1");
  });
});
