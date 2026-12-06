import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CardTitleBar } from "./CardTitleBar";

describe("CardTitleBar", () => {
  it("lets a long title wrap instead of clipping it", () => {
    const html = renderToStaticMarkup(
      <CardTitleBar title="General Register (GR) Number Settings" />,
    );
    expect(html).toContain("text-pretty");
    expect(html).not.toContain("truncate");
  });

  it("lets the subtitle reflow instead of truncating it", () => {
    const html = renderToStaticMarkup(
      <CardTitleBar
        title="Contact profile"
        subtitle="Name and phone live in Contacts — changes here do not change your sign-in email."
      />,
    );
    expect(html).toContain("text-pretty");
    expect(html).toContain("Name and phone live in Contacts");
    // A subtitle is explanatory copy: it must wrap at narrow widths, not clip
    // (`mms-ui-ux-design` §4 — text resilience at 375px).
    expect(html).not.toContain('class="m-0 truncate text-xs');
  });
});
