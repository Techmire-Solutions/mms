import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ModuleImportDialog", () => ({
  ModuleImportDialog: ({
    actions,
  }: {
    actions: { fileName: string; handleFileSelect: (file: File) => Promise<void> };
  }) => (
    <div>
      <span data-testid="import-file-name">{actions.fileName}</span>
      <button
        type="button"
        onClick={() =>
          void actions.handleFileSelect(
            new File(['Name\n"Sara"\n'], "people.csv", { type: "text/csv" }),
          )
        }
      >
        Select file
      </button>
    </div>
  ),
}));

import { StandardModuleCsvImportDialog } from "./StandardModuleCsvImportDialog";

describe("StandardModuleCsvImportDialog first-open state", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = "";
  });

  it("clears a previous file when the dialog is reopened", async () => {
    const renderDialog = (open: boolean) =>
      root.render(
        <StandardModuleCsvImportDialog
          open={open}
          onClose={() => {}}
          canWrite
          apiPath="/api/test/import"
          schema={
            {
              moduleId: "test",
              entityNounPlural: "people",
              defaultFilename: "people.csv",
              importMappings: [{ key: "name", header: "Name", required: true }],
              fromImportCsv: (text: string) => ({
                rows: text.includes("Sara") ? [{ name: "Sara" }] : [],
                missingHeaders: [],
                rowErrors: [],
              }),
            } as unknown as Parameters<typeof StandardModuleCsvImportDialog>[0]["schema"]
          }
        />,
      );

    await act(async () => {
      renderDialog(true);
    });
    await act(async () => {
      container.querySelector("button")?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelector('[data-testid="import-file-name"]')?.textContent).toBe(
      "people.csv",
    );

    await act(async () => {
      renderDialog(false);
    });
    await act(async () => {
      renderDialog(true);
    });
    expect(container.querySelector('[data-testid="import-file-name"]')?.textContent).toBe("");
  });
});
