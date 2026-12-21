import React, { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { UsersCsvImportDialog } from "./UsersCsvImportDialog";

function renderWithQuery(ui: React.ReactNode): React.ReactNode {
  return <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;
}

vi.mock("@mms/fe-core/api/download", () => ({
  triggerFileDownload: vi.fn(),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@mms/fe-core/i18n", async () => {
  const { useTranslationEnMock } = await import("../test/useTranslationEnMock");
  return { useTranslation: useTranslationEnMock() };
});
vi.mock("@mms/fe-core/i18n", async () => {
  const { useTranslationEnMock } = await import("../test/useTranslationEnMock");
  return { useTranslation: useTranslationEnMock() };
});

const mockStartServerImport = vi.fn().mockResolvedValue({
  id: "job-users-1",
  label: "Imported 1 user",
  status: "completed",
  progress: { current: 1, total: 1 },
});

vi.mock("@mms/fe-core/backgroundJobs/startServerModuleCsvImport", () => ({
  startServerModuleCsvImport: (...args: unknown[]) => mockStartServerImport(...args),
}));

vi.mock("@mms/fe-core/api/client", () => ({
  apiJson: vi.fn().mockResolvedValue({ errors: [] }),
}));

describe("UsersCsvImportDialog", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
  });

  it("renders nothing when closed or without write permission", () => {
    act(() => {
      root.render(
        renderWithQuery(<UsersCsvImportDialog open={false} onClose={vi.fn()} canWrite={true} />),
      );
    });
    expect(document.body.textContent).toBe("");

    act(() => {
      root.render(
        renderWithQuery(<UsersCsvImportDialog open={true} onClose={vi.fn()} canWrite={false} />),
      );
    });
    expect(document.body.textContent).toBe("");
  });

  it("renders user import modal and triggers template download from SSOT schema", async () => {
    const { triggerFileDownload } = await import("@mms/fe-core/api/download");

    act(() => {
      root.render(
        renderWithQuery(<UsersCsvImportDialog open={true} onClose={vi.fn()} canWrite={true} />),
      );
    });

    expect(document.body.textContent).toContain("Import");
    expect(document.body.textContent).toContain("CSV template");

    const templateBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("CSV template"),
    );
    expect(templateBtn).toBeDefined();

    act(() => {
      templateBtn?.click();
    });

    expect(triggerFileDownload).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.stringMatching(/_import_template\.csv$/),
    );
  });

  it("accepts a valid exported user CSV and initiates background import", async () => {
    const onClose = vi.fn();

    act(() => {
      root.render(
        renderWithQuery(<UsersCsvImportDialog open={true} onClose={onClose} canWrite={true} />),
      );
    });

    const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeDefined();

    // Exact export headers from usersTransferSchema
    const csvContent =
      '"Full Name","Email Address","Role","Status"\n"Fatima Zahra","fatima@madrasa.org","teacher","active"';
    const file = new File([csvContent], "exported_users.csv", { type: "text/csv" });

    await act(async () => {
      Object.defineProperty(fileInput, "files", {
        value: [file],
        writable: true,
      });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(document.body.textContent).toContain("exported_users.csv");
    expect(document.body.textContent).toContain("1 row(s) read from the file");

    const importBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Import 1 record(s)"),
    );
    expect(importBtn).toBeDefined();

    await act(async () => {
      importBtn?.click();
    });

    expect(mockStartServerImport).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/api/users/import",
        body: expect.objectContaining({
          rows: [
            expect.objectContaining({
              name: "Fatima Zahra",
              email: "fatima@madrasa.org",
              role: "teacher",
              status: "active",
            }),
          ],
        }),
      }),
    );
  });
});
