import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ModuleImportDialog } from "@mms/fe-core/components/ModuleImportDialog";
vi.mock("@mms/fe-core/i18n", async () => {
  const { useTranslationEnMock } = await import("@/test/useTranslationEnMock");
  return { useTranslation: useTranslationEnMock() };
});

describe("ModuleImportDialog", () => {
  let container: HTMLDivElement;
  let root: Root;

  const baseActions = {
    fileName: "",
    parsedRows: [],
    missingHeaders: [],
    rowErrors: [],
    preflightErrors: [],
    preflightUnavailable: null,
    isPreflighting: false,
    isImporting: false,
    progress: null,
    completedJob: null,
    handleFileSelect: vi.fn(),
    handleDownloadTemplate: vi.fn(),
    handleStartImport: vi.fn(),
    resetState: vi.fn(),
  };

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
        <ModuleImportDialog
          open={false}
          onClose={vi.fn()}
          title="Import Students"
          canWrite={true}
          actions={baseActions}
        />,
      );
    });
    expect(document.body.textContent).toBe("");

    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Students"
          canWrite={false}
          actions={baseActions}
        />,
      );
    });
    expect(document.body.textContent).toBe("");
  });

  it("renders dropzone and template download button when open", () => {
    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Students"
          canWrite={true}
          actions={baseActions}
        />,
      );
    });

    expect(document.body.textContent).toContain("Import Students");
    expect(document.body.textContent).toContain("CSV template");
    expect(document.body.textContent).toContain("Drop a CSV or Excel file here");

    const templateBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("CSV template"),
    );
    expect(templateBtn).toBeDefined();
    act(() => {
      templateBtn?.click();
    });
    expect(baseActions.handleDownloadTemplate).toHaveBeenCalledWith("csv");
  });

  it("triggers file picker when clicking the dropzone and forwards selected file", async () => {
    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Students"
          canWrite={true}
          actions={baseActions}
        />,
      );
    });

    const fileInput = document.body.querySelector(
      'input[type="file"]#module-csv-file-input',
    ) as HTMLInputElement;
    expect(fileInput).not.toBeNull();

    const clickSpy = vi.spyOn(fileInput, "click");
    const dropzoneButton = Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Drop a CSV or Excel file here"),
    );
    expect(dropzoneButton).not.toBeNull();

    act(() => {
      dropzoneButton?.click();
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const file = new File(["id,name\n1,Ahmed"], "students.csv", { type: "text/csv" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", {
        value: [file],
      });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(baseActions.handleFileSelect).toHaveBeenCalledWith(file);
    expect(fileInput.value).toBe("");
  });

  it("displays parsed rows ready to import and triggers import", () => {
    const actions = {
      ...baseActions,
      fileName: "students.csv",
      parsedRows: [{ id: "1", name: "Ahmed" }],
    };

    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Students"
          canWrite={true}
          actions={actions}
        />,
      );
    });

    expect(document.body.textContent).toContain("students.csv");
    expect(document.body.textContent).toContain("1 row(s) read from the file");

    const importBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Import 1 record(s)"),
    );
    expect(importBtn).toBeDefined();
    act(() => {
      importBtn?.click();
    });
    expect(actions.handleStartImport).toHaveBeenCalledTimes(1);
  });
  it("given a failed server check, should offer Retry instead of importing every row as new", () => {
    const actions = {
      ...baseActions,
      fileName: "contacts.xlsx",
      parsedRows: [{ id: "1", name: "Ahmed" }],
      preflightUnavailable: "Could not validate the file. Try again.",
      retryPreflight: vi.fn(),
    };

    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Contacts"
          canWrite={true}
          actions={actions}
        />,
      );
    });

    const buttons = Array.from(document.body.querySelectorAll("button"));
    expect(buttons.some((btn) => btn.textContent?.includes("Import 1 record(s)"))).toBe(false);
    expect(document.body.textContent).not.toContain("New records");
    act(() => {
      buttons.find((btn) => btn.textContent?.trim() === "Retry")?.click();
    });
    expect(actions.retryPreflight).toHaveBeenCalledTimes(1);
  });

  it("given rows that are already saved, should offer to download the rows to check", () => {
    const actions = {
      ...baseActions,
      fileName: "contacts.xlsx",
      parsedRows: [{ id: "1", name: "Ahmed" }],
      existingMatches: [
        { row: 2, existingId: "c1", existingLabel: "Ahmed", matchedOn: "Name with phone" },
      ],
      handleDownloadFailedRows: vi.fn(),
    };

    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Contacts"
          canWrite={true}
          actions={actions}
        />,
      );
    });

    const download = Array.from(document.body.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Download rows to check",
    );
    act(() => {
      download?.click();
    });
    expect(actions.handleDownloadFailedRows).toHaveBeenCalledTimes(1);
  });

  it("shows the duplicate-row policy when the shared import supports it", () => {
    const actions = {
      ...baseActions,
      fileName: "students.csv",
      parsedRows: [{ id: "1" }],
      duplicatePolicy: "allow" as const,
      setDuplicatePolicy: vi.fn(),
    };

    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Students"
          canWrite={true}
          actions={actions}
        />,
      );
    });

    expect(document.body.textContent).toContain("Duplicate rows in this file");
  });
  it("hides the duplicate-row policy when the file repeats no row", () => {
    const actions = {
      ...baseActions,
      fileName: "students.csv",
      parsedRows: [{ id: "1" }],
      duplicatePolicy: "allow" as const,
      setDuplicatePolicy: vi.fn(),
      hasDuplicateRows: false,
    };

    act(() => {
      root.render(
        <ModuleImportDialog
          open={true}
          onClose={vi.fn()}
          title="Import Students"
          canWrite={true}
          actions={actions}
        />,
      );
    });

    expect(document.body.textContent).not.toContain("Duplicate rows in this file");
  });
});
