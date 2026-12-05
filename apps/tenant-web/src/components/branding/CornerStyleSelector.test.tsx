import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import CornerStyleSelector from "./CornerStyleSelector";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("CornerStyleSelector", () => {
  it("puts aria-valuetext on the slider thumb, not the slider root", () => {
    const html = renderToStaticMarkup(<CornerStyleSelector value="rounded" onChange={vi.fn()} />);
    const doc = new DOMParser().parseFromString(html, "text/html");
    const root = doc.querySelector('[data-slot="slider"]');
    const thumb = doc.querySelector('[data-slot="slider-thumb"]');

    expect(root?.hasAttribute("aria-valuetext")).toBe(false);
    expect(thumb?.getAttribute("aria-valuetext")).toBeTruthy();
  });
});
