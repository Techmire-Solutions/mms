import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ThemeModeSelector from "./ThemeModeSelector";

vi.mock("../../i18n/index.js", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("ThemeModeSelector", () => {
  it("lets radio labels wrap instead of clipping inside the nowrap button", () => {
    const html = renderToStaticMarkup(<ThemeModeSelector value="system" onChange={vi.fn()} />);

    expect(html).toContain('role="radiogroup"');
    expect(html).toContain("whitespace-normal");
    expect(html).toContain("theme.displayModeSystemDesc");
  });
});
