import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { PlatformHeaderBrand } from "./PlatformHeaderBrand";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key === "entry.productName" ? "Institute Management System" : "Platform Console",
  }),
}));

vi.mock("@/platform/features/settings/hooks/usePlatformBranding", () => ({
  usePlatformBranding: () => ({ logoUrl: null }),
}));

describe("PlatformHeaderBrand", () => {
  it("uses the visible brand text as the accessible name", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PlatformHeaderBrand />
      </MemoryRouter>,
    );

    // A separate aria-label did not include the CSS-uppercased visible text, which
    // axe reports as `label-content-name-mismatch` (WCAG 2.5.3).
    expect(html).not.toContain('aria-label="Institute Management System Platform Console"');
    expect(html).toContain("Institute Management System");
    expect(html).toContain("Platform Console");
    // The visible copy is `hidden sm:flex`; below sm the sr-only text keeps the link named.
    expect(html).toContain("sr-only");
  });
});
