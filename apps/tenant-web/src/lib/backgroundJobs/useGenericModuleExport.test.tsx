import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useGenericModuleExport } from "./useGenericModuleExport";
import * as exportModule from "@mms/fe-core/lib/startServerModuleCsvExport";
import * as jobApi from "@mms/fe-core/backgroundJobs/api";
import { notify } from "@mms/fe-core/notify";
import { BackgroundJobCancelledError } from "@mms/fe-core/backgroundJobs";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

vi.mock("@mms/fe-core/tenant", () => ({
  useOptionalTenant: () => ({ subdomain: "demo" }),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@mms/fe-core/lib/startServerModuleCsvExport", () => ({
  startServerModuleCsvExport: vi.fn(),
}));

vi.mock("@mms/fe-core/backgroundJobs/api", () => ({
  downloadBackgroundJobArtifact: vi.fn(),
}));

describe("useGenericModuleExport", () => {
  let container: HTMLDivElement;
  let root: Root;
  let hookResult: ReturnType<typeof useGenericModuleExport>;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  function renderTestHook() {
    function TestComponent() {
      hookResult = useGenericModuleExport({
        path: "/api/test/export/csv",
        filename: "test.csv",
      });
      return null;
    }

    act(() => {
      root.render(<TestComponent />);
    });
  }

  it("triggers export and downloads artifact on success", async () => {
    vi.mocked(exportModule.startServerModuleCsvExport).mockResolvedValueOnce({
      id: "job-1",
      moduleId: "test",
      kind: "export_csv",
      label: "Export test",
      status: "completed",
      progress: { current: 10, total: 10 },
      hasDownload: true,
      createdAt: new Date().toISOString(),
    });

    renderTestHook();

    await act(async () => {
      await hookResult.handleExport();
    });

    expect(exportModule.startServerModuleCsvExport).toHaveBeenCalledWith({
      path: "/api/test/export/csv",
      body: expect.objectContaining({
        filename: "demo_test.csv",
      }),
    });
    expect(jobApi.downloadBackgroundJobArtifact).toHaveBeenCalledWith("job-1", "demo_test.csv");
    expect(notify.success).toHaveBeenCalled();
  });

  it("treats cancellation as a neutral outcome", async () => {
    vi.mocked(exportModule.startServerModuleCsvExport).mockRejectedValueOnce(
      new BackgroundJobCancelledError(),
    );

    renderTestHook();

    await act(async () => {
      await hookResult.handleExport();
    });

    expect(notify.info).toHaveBeenCalledWith("backgroundJobs.cancelled");
    expect(notify.error).not.toHaveBeenCalled();
    expect(notify.success).not.toHaveBeenCalled();
  });

  it("handles failure gracefully and notifies error", async () => {
    vi.mocked(exportModule.startServerModuleCsvExport).mockRejectedValueOnce(
      new Error("Network error"),
    );

    renderTestHook();

    await act(async () => {
      await hookResult.handleExport();
    });

    expect(notify.error).toHaveBeenCalledWith("common.export", {
      description: "Network error",
    });
  });

  it("fails instead of reporting success when the export has no downloadable artifact", async () => {
    vi.mocked(exportModule.startServerModuleCsvExport).mockResolvedValueOnce({
      id: "job-2",
      moduleId: "test",
      kind: "export_csv",
      label: "Export test",
      status: "completed",
      hasDownload: false,
      createdAt: new Date().toISOString(),
    });

    renderTestHook();

    await act(async () => {
      await hookResult.handleExport();
    });

    expect(jobApi.downloadBackgroundJobArtifact).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalledWith("common.export", {
      description: "Export file not found or expired",
    });
    expect(notify.success).not.toHaveBeenCalled();
  });
});
