import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportExistingMatch } from "@mms/contracts";
import { APP_TRANSLATIONS_EN } from "@mms/contracts/translations/en";
import { ModuleImportReviewPanel } from "./ModuleImportReviewPanel";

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

const rows = [{ name: "Ali" }, { name: "Sara" }, { name: "Omar" }];

function match(row: number, name: string, changes?: string[]): ImportExistingMatch {
  return {
    row,
    existingId: `c-${row}`,
    existingLabel: name,
    matchedOn: "Name with phone",
    ...(changes ? { changes } : {}),
  };
}

describe("ModuleImportReviewPanel change detection", () => {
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

  function renderPanel(
    existingMatches: ImportExistingMatch[],
    clearBlankCells?: { checked: boolean; onChange: (checked: boolean) => void },
  ): void {
    act(() => {
      root.render(
        <ModuleImportReviewPanel
          parsedRows={rows}
          parsedRowNumbers={[2, 3, 4]}
          previewColumns={[{ key: "name", header: "Full Name" }]}
          fileRowErrors={[]}
          preflightErrors={[]}
          existingMatches={existingMatches}
          existingPolicy="skip"
          setExistingPolicy={vi.fn()}
          disabled={false}
          clearBlankCells={clearBlankCells}
        />,
      );
    });
  }

  function tileTexts(): string[] {
    return Array.from(container.querySelectorAll("ul[aria-live] > li")).map(
      (tile) => tile.textContent ?? "",
    );
  }

  it("given an edited row among saved rows, should count it in the Changes tile, list its fields and warn that skip drops it", () => {
    // Arrange + Act
    renderPanel([
      match(2, "Ali", []),
      match(3, "Sara", []),
      match(4, "Omar", ["Gender", "Phone Number"]),
    ]);

    // Assert
    const text = container.textContent ?? "";
    expect(tileTexts()).toContain("1Changes");
    expect(text).toContain("These rows differ from the saved record:");
    expect(text).toContain("Row 4: Omar — changed: Gender, Phone Number");
    expect(text).toContain("Row 2: matches Ali");
    expect(text).not.toContain("Row 4: matches Omar");
    expect(text).toContain("1 saved record(s) differ from the file");
  });

  it("given untouched rows, should show zero changes and no change list or skip warning", () => {
    // Arrange + Act
    renderPanel([match(2, "Ali", []), match(3, "Sara", [])]);

    // Assert
    const text = container.textContent ?? "";
    expect(tileTexts()).toContain("0Changes");
    expect(text).not.toContain("These rows differ");
    expect(text).not.toContain("differ from the file");
  });

  it("given a module that does not compare rows, should not show a Changes tile", () => {
    // Arrange + Act
    renderPanel([match(2, "Ali")]);

    // Assert
    expect(tileTexts()).toHaveLength(3);
  });

  it("given a field the file emptied, should offer the off-by-default switch to erase saved values", () => {
    // Arrange
    const onChange = vi.fn();

    // Act
    renderPanel([match(2, "Ali", ["CNIC / National ID (emptied)"])], { checked: false, onChange });
    const toggle = container.querySelector<HTMLButtonElement>('button[role="switch"]');
    act(() => toggle?.click());

    // Assert
    expect(container.textContent).toContain("Erase saved values for cells left blank in the file");
    expect(toggle?.getAttribute("aria-checked")).toBe("false");
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("given changes with no emptied field, should not offer the erase switch", () => {
    // Arrange + Act
    renderPanel([match(2, "Ali", ["Gender"])], { checked: false, onChange: vi.fn() });

    // Assert
    expect(container.querySelector('button[role="switch"]')).toBeNull();
  });
});
