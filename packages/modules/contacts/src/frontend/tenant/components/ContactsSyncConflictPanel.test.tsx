import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ContactsSyncConflictPanel } from "./ContactsSyncConflictPanel.js";
import {
  getContactsSyncConflicts,
  requeueAllContactsSyncConflicts,
} from "@mms/mod-contacts/frontend/tenant/lib/contactsSyncOutbox";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../hooks/useContactsSyncOutbox", () => ({
  useContactsSyncOutbox: () => ({
    flush: vi.fn(),
    refreshCounts: vi.fn(),
  }),
}));

vi.mock("@mms/mod-contacts/frontend/tenant/lib/contactsSyncOutbox", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getContactsSyncConflicts: vi.fn(() => []),
  describeContactsOutboxEntry: () => ({ title: "Conflict" }),
  dismissContactsSyncConflict: vi.fn(),
  requeueAllContactsSyncConflicts: vi.fn(),
}));

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("./ContactsSyncConflictRow", () => ({
  ContactsSyncConflictRow: ({ entry }: { entry: { id: string } }) => <li>row {entry.id}</li>,
}));

vi.mock("@mms/fe-core/components/Modal", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  Modal: ({
    open,
    title,
    children,
    footer,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
  }) =>
    open ? (
      <div data-testid="modal">
        <h2>{title}</h2>
        <div>{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    ) : null,
}));

describe("ContactsSyncConflictPanel Component", () => {
  it("renders conflict modal with empty notice when there are no conflicts", () => {
    const html = renderToStaticMarkup(<ContactsSyncConflictPanel open={true} onClose={vi.fn()} />);

    expect(html).toContain("contacts.sync.conflictReviewTitle");
    expect(html).toContain("contacts.sync.conflictReviewEmpty");
  });

  it("clears a failed retry banner when the panel is reopened", async () => {
    const conflict = {
      id: "conflict-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      failedAt: "2026-01-01T00:00:00.000Z",
      kind: "delete",
      contactId: "contact-1",
    };
    vi.mocked(getContactsSyncConflicts).mockReturnValue([conflict] as never);
    vi.mocked(requeueAllContactsSyncConflicts).mockRejectedValueOnce(new Error("retry failed"));

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const render = (open: boolean) =>
      root.render(<ContactsSyncConflictPanel open={open} onClose={vi.fn()} />);

    await act(async () => render(true));
    const retryAll = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("contacts.sync.conflictRetryAll"),
    );
    await act(async () => retryAll?.click());
    expect(container.querySelector('[role="alert"]')).not.toBeNull();

    await act(async () => render(false));
    await act(async () => render(true));
    expect(container.querySelector('[role="alert"]')).toBeNull();

    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });
});
