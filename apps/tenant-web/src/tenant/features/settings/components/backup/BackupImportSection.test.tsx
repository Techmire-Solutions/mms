import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import BackupImportSection from "./BackupImportSection";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("BackupImportSection", () => {
  it("uses the visible drop-zone text as the accessible name (no aria-label override)", () => {
    const html = renderToStaticMarkup(
      <BackupImportSection
        dragActive={false}
        selectedFileName={null}
        uploadLimitLabel="50 MB"
        onDragActiveChange={vi.fn()}
        onFileSelected={vi.fn()}
      />,
    );

    const doc = new DOMParser().parseFromString(html, "text/html");
    const label = doc.querySelector('label[for="workspace-backup"]');

    // Axe label-content-name-mismatch: the old aria-label ("Restore from file")
    // did not contain the visible drop instructions.
    expect(label?.hasAttribute("aria-label")).toBe(false);
    expect(label?.textContent).toContain("backup.dropzone");
  });
});
