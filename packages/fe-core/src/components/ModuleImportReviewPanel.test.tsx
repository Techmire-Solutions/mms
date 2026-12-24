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

  function renderPanel(existingMatches: ImportExistingMatch[]): void {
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
        />,
      );
    });
  }

  it("given an edited row among saved rows, should list it first with the changed fields and warn that skip drops it", () => {
    // Arrange + Act
    renderPanel([
      match(2, "Ali", []),
      match(3, "Sara", []),
      match(4, "Omar", ["Gender", "Phone Number"]),
    ]);

    // Assert
    const text = container.textContent ?? "";
    expect(text).toContain("1 with changes");
    expect(text.indexOf("Row 4: Omar — changed: Gender, Phone Number")).toBeLessThan(
      text.indexOf("Row 2: matches Ali"),
    );
    expect(text).toContain("1 saved record(s) differ from the file");
    expect(text).toContain("Changed");
  });

  it("given untouched rows, should report no changes and no skip warning", () => {
    // Arrange + Act
    renderPanel([match(2, "Ali", []), match(3, "Sara", [])]);

    // Assert
    const text = container.textContent ?? "";
    expect(text).toContain("0 with changes");
    expect(text).not.toContain("differ from the file");
  });

  it("given a module that does not compare rows, should not show a change count", () => {
    // Arrange + Act
    renderPanel([match(2, "Ali")]);

    // Assert
    expect(container.textContent).not.toContain("with changes");
  });
});
