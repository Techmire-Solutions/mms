import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DenominationIcon, normalizeDenominationIcon } from "./DenominationIcon.js";

describe("DenominationIcon", () => {
  it("maps every legacy emoji value to a semantic icon name", () => {
    expect(normalizeDenominationIcon("⭐")).toBe("Star");
    expect(normalizeDenominationIcon("🌟")).toBe("Sparkles");
    expect(normalizeDenominationIcon("✨")).toBe("Sparkles");
    expect(normalizeDenominationIcon("💎")).toBe("Gem");
    expect(normalizeDenominationIcon("👑")).toBe("Crown");
    expect(normalizeDenominationIcon("🏆")).toBe("Trophy");
    expect(normalizeDenominationIcon("🎖️")).toBe("Medal");
    expect(normalizeDenominationIcon("📿")).toBe("Heart");
  });

  it("keeps semantic names and falls back to Star", () => {
    expect(normalizeDenominationIcon("Crown")).toBe("Crown");
    expect(normalizeDenominationIcon("")).toBe("Star");
    expect(normalizeDenominationIcon(null)).toBe("Star");
    expect(normalizeDenominationIcon("unknown-icon")).toBe("Star");
  });

  it("renders an aria-hidden Lucide SVG instead of an emoji glyph", () => {
    const html = renderToStaticMarkup(<DenominationIcon name="⭐" className="h-4 w-4" />);
    expect(html).toContain("lucide-star");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("⭐");
  });
});
