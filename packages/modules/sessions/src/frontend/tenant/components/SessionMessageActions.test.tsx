import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "../lib/sessionsData";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  canWriteMessaging: true,
  send: vi.fn(),
  closeComposer: vi.fn(),
}));

vi.mock("../hooks/useSessionMessageActions", () => ({
  useSessionMessageActions: () => ({
    pending: null,
    send: h.send,
    messagingTarget: null,
    closeComposer: h.closeComposer,
    canWriteMessaging: h.canWriteMessaging,
  }),
}));

vi.mock("../host/TenantMessageComposerLauncher", () => ({
  TenantMessageComposerLauncher: () => null,
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { SessionMessageActions } from "./SessionMessageActions";

const session = { id: "sess-1", name: "Hifz 2026", status: "open" } as unknown as Session;

describe("SessionMessageActions", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
    h.canWriteMessaging = true;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("renders the message trigger for a session when the user may send messages", async () => {
    await act(async () => {
      root.render(<SessionMessageActions session={session} />);
    });

    expect(container.textContent).toContain("sessions.message.action");
  });

  it("hides the trigger without messaging.write", async () => {
    h.canWriteMessaging = false;

    await act(async () => {
      root.render(<SessionMessageActions session={session} />);
    });

    expect(container.textContent).not.toContain("sessions.message.action");
  });

  it("hides the trigger for an archived session", async () => {
    await act(async () => {
      root.render(
        <SessionMessageActions
          session={{ ...session, deletedAt: "2026-01-01T00:00:00.000Z" } as Session}
        />,
      );
    });

    expect(container.textContent).not.toContain("sessions.message.action");
  });
});
