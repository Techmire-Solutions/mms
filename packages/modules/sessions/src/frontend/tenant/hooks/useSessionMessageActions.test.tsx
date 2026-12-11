import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  fetchRecipients: vi.fn(),
  openComposer: vi.fn(),
  closeComposer: vi.fn(),
  notifyError: vi.fn(),
}));

vi.mock("./sessionMessageQueries", () => ({
  fetchSessionMessageRecipients: h.fetchRecipients,
}));

vi.mock("../host/useMessageComposerState", () => ({
  useMessageComposerState: () => ({
    messagingTarget: null,
    setMessagingTarget: vi.fn(),
    openComposer: h.openComposer,
    closeComposer: h.closeComposer,
    canWriteMessaging: true,
  }),
}));

vi.mock("@mms/fe-core/notify", () => ({ notify: { error: h.notifyError } }));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { useSessionMessageActions } from "./useSessionMessageActions";

type Api = ReturnType<typeof useSessionMessageActions>;
let api: Api;

function Harness() {
  api = useSessionMessageActions("sess-1");
  return null;
}

const recipients = [
  { id: "c1", name: "Qari Usama", phone: "+923001234567" },
  { id: "c2", name: "Ustadh Ali", phone: "+923007654321", email: "ali@example.com" },
];

describe("useSessionMessageActions", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<Harness />);
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("resolves the audience and opens the composer on the chosen channel", async () => {
    h.fetchRecipients.mockResolvedValueOnce(recipients);

    await act(async () => {
      await api.send("students", "sms");
    });

    expect(h.fetchRecipients).toHaveBeenCalledWith("sess-1", "students");
    expect(h.openComposer).toHaveBeenCalledWith("sms", recipients);
    expect(h.notifyError).not.toHaveBeenCalled();
    expect(api.pending).toBeNull();
  });

  it("does not open the composer when the audience has no reachable recipients", async () => {
    h.fetchRecipients.mockResolvedValueOnce([]);

    await act(async () => {
      await api.send("teachers", "whatsapp");
    });

    expect(h.openComposer).not.toHaveBeenCalled();
    expect(h.notifyError).toHaveBeenCalledWith("sessions.message.empty");
  });

  it("surfaces a failed resolution as a toast instead of an empty composer", async () => {
    h.fetchRecipients.mockRejectedValueOnce(new Error("boom"));

    await act(async () => {
      await api.send("faculty", "email");
    });

    expect(h.openComposer).not.toHaveBeenCalled();
    expect(h.notifyError).toHaveBeenCalledWith("sessions.message.failed", {
      description: undefined,
    });
    expect(api.pending).toBeNull();
  });

  it("ignores a second action while the first audience is still resolving", async () => {
    let resolveFirst!: (value: typeof recipients) => void;
    h.fetchRecipients.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    );

    let first: Promise<void>;
    await act(async () => {
      first = api.send("students", "sms");
    });
    await act(async () => {
      await api.send("faculty", "sms");
    });

    expect(h.fetchRecipients).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirst(recipients);
      await first;
    });
    expect(h.openComposer).toHaveBeenCalledTimes(1);
  });
});
