import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardTierSkeleton } from "./DashboardTierSkeleton.js";

describe("DashboardTierSkeleton", () => {
  it("reserves the desktop panel height the deferred tier will take", () => {
    const html = renderToStaticMarkup(<DashboardTierSkeleton />);
    // 280 px on mobile, ~the measured 633 px panel row on desktop: a reserved slot
    // is what stops the swap from shifting the page (CLS 0.157 on production).
    expect(html).toContain("min-h-[280px]");
    expect(html).toContain("lg:min-h-[600px]");
    expect(html).toContain('aria-hidden="true"');
  });
});
