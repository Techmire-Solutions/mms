import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BackgroundJobRecord } from "@mms/contracts";
import { APP_TRANSLATIONS_EN } from "@mms/contracts/translations/en";
import { ModuleImportCompletedPanel } from "./ModuleImportCompletedPanel";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../i18n/index.js", () => ({
  useTranslation: () => ({
    t: (key: string, params: Record<string, string | number> = {}) =>
      ((APP_TRANSLATIONS_EN as Record<string, string>)[key] ?? key).replace(
        /\{(\w+)\}/g,
        (_match: string, name: string) => String(params[name] ?? ""),
      ),
  }),
}));

function job(partial: Partial<BackgroundJobRecord>): BackgroundJobRecord {
  return {
    id: "job-1",
    moduleId: "contacts",
    kind: "import",
    status: "completed",
    label: "Imported 100 of 100 contacts",
    createdAt: "2026-12-18T00:00:00.000Z",
    progress: { current: 100, total: 100 },
    ...partial,
  };
}

describe("ModuleImportCompletedPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function renderPanel(record: BackgroundJobRecord): void {
    act(() => {
      root.render(
        <ModuleImportCompletedPanel job={record} fileRowErrors={[]} onImportAnother={vi.fn()} />,
      );
    });
  }

  it("given a re-import of existing records, should say they were updated, not added", () => {
    // Arrange + Act
    renderPanel(job({ addedCount: 0, updatedCount: 100 }));

    // Assert
    expect(container.textContent).toContain("0 added · 100 updated (already existed)");
  });

  it("given a job without added and updated counts, should not show that line", () => {
    // Arrange + Act
    renderPanel(job({}));

    // Assert
    expect(container.textContent).not.toContain("updated (already existed)");
    expect(container.textContent).toContain("100 of 100 rows imported");
  });
});
