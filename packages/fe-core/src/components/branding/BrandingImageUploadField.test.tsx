import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ImageUploadField } from "./BrandingImageUploadField";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

function renderField(): Document {
  const html = renderToStaticMarkup(
    <ImageUploadField
      id="branding-logo"
      label="Logo"
      hint="Upload a logo"
      value="https://example.com/logo.png"
      onChange={vi.fn()}
      onClear={vi.fn()}
    />,
  );
  return new DOMParser().parseFromString(html, "text/html");
}

describe("ImageUploadField", () => {
  it("uses a native upload button without nested interactive controls", () => {
    const doc = renderField();
    const uploadButton = [...doc.querySelectorAll("button")].find((button) =>
      button.hasAttribute("aria-describedby"),
    );

    expect(uploadButton).not.toBeNull();
    // The old aria-labelledby pointed at the hidden file input (empty text), so
    // the button's visible copy was not in its name (WCAG 2.5.3).
    expect(uploadButton?.hasAttribute("aria-labelledby")).toBe(false);
    expect(doc.querySelector('[role="button"]')).toBeNull();
    expect(uploadButton?.querySelector("button, input, a[href], [tabindex]")).toBeNull();
  });

  it("keeps the remove control outside the upload button", () => {
    const doc = renderField();
    const uploadButton = [...doc.querySelectorAll("button")].find((button) =>
      button.hasAttribute("aria-describedby"),
    );
    const removeButton = uploadButton?.parentElement?.querySelector("button[aria-label]");

    expect(removeButton).not.toBeNull();
    expect(uploadButton?.contains(removeButton ?? null)).toBe(false);
  });
});
