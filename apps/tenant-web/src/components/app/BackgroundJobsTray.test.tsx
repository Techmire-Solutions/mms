import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BackgroundJobsTray } from "@mms/fe-core/components/BackgroundJobsTray";
import type { BackgroundJobRecord } from "@mms/contracts";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("BackgroundJobsTray", () => {
  it("offers cancellation for a running job", async () => {
    const jobs: BackgroundJobRecord[] = [
      {
        id: "job-cancel",
        kind: "export",
        label: "Export Contacts",
        status: "running",
        moduleId: "contacts",
        createdAt: "2026-09-27T10:00:00.000Z",
        progress: { current: 5, total: 10 },
      },
    ];
    const onCancel = vi.fn().mockResolvedValue(undefined);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<BackgroundJobsTray jobs={jobs} onCancel={onCancel} />);
    });

    const trigger = container.querySelector("button");
    await act(async () => {
      trigger?.click();
    });

    const cancelBtn = document.body.querySelector("button[aria-label='backgroundJobs.cancel']");
    expect(cancelBtn).not.toBeNull();
    await act(async () => {
      (cancelBtn as HTMLButtonElement)?.click();
    });
    expect(onCancel).toHaveBeenCalledWith("job-cancel");

    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it("keeps the trigger visible with no jobs so it survives Clear finished", () => {
    const markup = renderToStaticMarkup(<BackgroundJobsTray jobs={[]} />);
    expect(markup).toContain("backgroundJobs.trayLabel");
    expect(markup).not.toContain("background-jobs-badge");
  });

  it("hides the trigger with no jobs only when hideWhenEmpty is set", () => {
    const markup = renderToStaticMarkup(<BackgroundJobsTray jobs={[]} hideWhenEmpty />);
    expect(markup).toBe("");
  });

  it("shows the empty state in the panel after every job is cleared", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<BackgroundJobsTray jobs={[]} />);
    });
    await act(async () => {
      container.querySelector("button")?.click();
    });
    expect(document.body.textContent).toContain("backgroundJobs.empty");
    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it("badges the number of ready downloads once nothing is running", () => {
    const done = (id: string): BackgroundJobRecord => ({
      id,
      kind: "export",
      label: `Export ${id}`,
      status: "completed",
      moduleId: "contacts",
      createdAt: "2026-09-27T10:00:00.000Z",
      hasDownload: true,
    });
    const container = document.createElement("div");
    const markup = renderToStaticMarkup(
      <BackgroundJobsTray jobs={[done("a"), done("b"), done("c")]} />,
    );
    container.innerHTML = markup;
    const badge = container.querySelector("[data-testid='background-jobs-badge']");
    expect(badge?.textContent).toBe("3");
    expect(container.querySelector("button")?.getAttribute("aria-label")).toContain(
      "backgroundJobs.summaryDownloads",
    );
  });

  it("renders badge and trigger when jobs exist", () => {
    const jobs: BackgroundJobRecord[] = [
      {
        id: "job-1",
        kind: "export",
        label: "Export Contacts",
        status: "running",
        moduleId: "contacts",
        createdAt: "2026-09-27T10:00:00.000Z",
        progress: { current: 5, total: 10 },
      },
    ];

    const markup = renderToStaticMarkup(<BackgroundJobsTray jobs={jobs} />);
    expect(markup).toContain("backgroundJobs.trayLabel");
    expect(markup).toContain("1");
  });

  it("handles interactions when mounted in DOM", async () => {
    const jobs: BackgroundJobRecord[] = [
      {
        id: "job-1",
        kind: "export",
        label: "Export Contacts",
        status: "completed",
        moduleId: "contacts",
        createdAt: "2026-09-27T10:00:00.000Z",
        hasDownload: true,
      },
    ];

    const onDismiss = vi.fn();
    const onRefresh = vi.fn();
    const onClearFinished = vi.fn();
    const onDownload = vi.fn().mockResolvedValue(undefined);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <BackgroundJobsTray
          jobs={jobs}
          onDismiss={onDismiss}
          onRefresh={onRefresh}
          onClearFinished={onClearFinished}
          onDownload={onDownload}
        />,
      );
    });

    const trigger = container.querySelector("button");
    expect(trigger).not.toBeNull();

    // Click trigger to open modal
    await act(async () => {
      trigger?.click();
    });

    // Check modal contents in document
    expect(document.body.textContent).toContain("Export Contacts");

    // Click refresh
    const refreshBtn = Array.from(document.body.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("backgroundJobs.refresh"),
    );
    await act(async () => {
      refreshBtn?.click();
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // Click dismiss
    const dismissBtn = document.body.querySelector("button[aria-label='backgroundJobs.dismiss']");
    await act(async () => {
      (dismissBtn as HTMLButtonElement)?.click();
    });
    expect(onDismiss).toHaveBeenCalledWith("job-1");

    // Click download
    const downloadBtn = document.body.querySelector("button[aria-label='backgroundJobs.download']");
    await act(async () => {
      (downloadBtn as HTMLButtonElement)?.click();
    });
    expect(onDownload).toHaveBeenCalledWith("job-1");

    // Click clear finished
    const clearBtn = Array.from(document.body.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("backgroundJobs.clearFinished"),
    );
    await act(async () => {
      clearBtn?.click();
    });
    expect(onClearFinished).toHaveBeenCalledTimes(1);

    // Verify exactly one Close button exists in the footer
    const footerButtons = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>("[data-slot='modal-footer'] button"),
    );
    expect(footerButtons).toHaveLength(1);
    expect(footerButtons[0]?.textContent).toContain("common.close");

    // Clicking close dismisses the modal
    await act(async () => {
      footerButtons[0]?.click();
    });
    expect(document.body.querySelector("[data-slot='modal-footer']")).toEqual(null);

    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it("refreshes after a failed download so stale download buttons disappear", async () => {
    const jobs: BackgroundJobRecord[] = [
      {
        id: "job-missing",
        kind: "export",
        label: "Export Contacts",
        status: "completed",
        moduleId: "contacts",
        createdAt: "2026-09-27T10:00:00.000Z",
        hasDownload: true,
      },
    ];
    const onDownload = vi.fn().mockRejectedValue(new Error("Export file not found or expired"));
    const onRefresh = vi.fn();

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<BackgroundJobsTray jobs={jobs} onDownload={onDownload} onRefresh={onRefresh} />);
    });

    const trigger = container.querySelector("button");
    await act(async () => {
      trigger?.click();
    });
    const downloadBtn = document.body.querySelector("button[aria-label='backgroundJobs.download']");
    expect(downloadBtn).not.toBeNull();
    await act(async () => {
      (downloadBtn as HTMLButtonElement)?.click();
    });

    expect(onDownload).toHaveBeenCalledWith("job-missing");
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
