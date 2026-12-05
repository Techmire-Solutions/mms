import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const mockState = vi.hoisted(() => ({
  status: "idle" as "idle" | "syncing" | "error",
  failedSyncs: [] as Array<{
    url: string;
    method: string;
    body: unknown;
    status?: number;
    timestamp: number;
  }>,
  retryFailedSyncs: vi.fn().mockResolvedValue(undefined),
  clearFailedSyncs: vi.fn(),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@/lib/db", () => ({
  getSyncStatus: () => mockState.status,
  getFailedSyncs: () => mockState.failedSyncs,
  retryFailedSyncs: mockState.retryFailedSyncs,
  clearFailedSyncs: mockState.clearFailedSyncs,
}));

import { SyncStatusBadge } from "./SyncStatusBadge";

describe("SyncStatusBadge", () => {
  beforeEach(() => {
    mockState.status = "idle";
    mockState.failedSyncs = [];
    mockState.retryFailedSyncs.mockClear();
    mockState.clearFailedSyncs.mockClear();
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders nothing when sync status is idle", () => {
    const markup = renderToStaticMarkup(<SyncStatusBadge />);
    expect(markup).toBe("");
  });

  it("renders interactive error badge, opens popover with failed items, and supports Retry/Clear", async () => {
    mockState.status = "error";
    mockState.failedSyncs = [
      {
        url: "/api/db/objects/kpi_config_contacts_all",
        method: "POST",
        body: ["total-contacts"],
        status: 400,
        timestamp: 1700000000000,
      },
    ];

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<SyncStatusBadge />);
    });

    const triggerButton = container.querySelector('button[aria-label="sync.status.errorAria"]');
    expect(triggerButton?.tagName).toBe("BUTTON");

    await act(async () => {
      triggerButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const bodyText = document.body.textContent ?? "";
    expect(bodyText).toContain("sync.status.failedItems");
    expect(bodyText).toContain("kpi_config_contacts_all");
    expect(bodyText).toContain("400");

    const buttons = Array.from(document.body.querySelectorAll("button"));
    const retryButton = buttons.find((btn) => btn.textContent?.includes("sync.status.retry"));
    const clearButton = buttons.find((btn) => btn.textContent?.includes("sync.status.clear"));

    expect(retryButton?.tagName).toBe("BUTTON");
    expect(clearButton?.tagName).toBe("BUTTON");

    await act(async () => {
      retryButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mockState.retryFailedSyncs).toHaveBeenCalledTimes(1);

    await act(async () => {
      clearButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mockState.clearFailedSyncs).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
  });
});
