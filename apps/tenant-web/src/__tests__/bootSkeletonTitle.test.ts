import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const html = fs.readFileSync(path.resolve(__dirname, "../../index.html"), "utf-8");

/**
 * The boot heading is a Largest Contentful Paint contract, not decoration.
 *
 * The authenticated dashboard's largest text is React's greeting, painted ~0.9 s
 * after the document; before this heading existed, LCP == the app-shell commit.
 * A text element painted by the document is credited when it paints and keeps its
 * entry even after React replaces it, so the document needs one *visible* box at
 * least as large as the greeting: 20 px/900 weight copy long enough to wrap two
 * lines, in a reserved 56 px box (`perf/SCORE-MODEL.md` §18).
 */
describe("boot skeleton heading", () => {
  it("paints exactly one real heading in the document", () => {
    const headings = html.match(/<h1\b[^>]*>/g) ?? [];
    expect(headings).toHaveLength(1);
    expect(headings[0]).toContain('class="mms-boot-title"');
  });

  it("puts the heading inside the welcome banner, before the card grid", () => {
    // Markup occurrences, not the earlier CSS rules of the same name.
    const banner = html.indexOf('class="mms-welcome-banner"');
    const heading = html.indexOf("<h1");
    const grid = html.indexOf('class="mms-cards-grid"');
    expect(banner).toBeGreaterThan(-1);
    expect(heading).toBeGreaterThan(banner);
    expect(grid).toBeGreaterThan(heading);
  });

  it("carries visible copy so Chrome can credit it", () => {
    const text = /<h1 class="mms-boot-title">([^<]+)<\/h1>/.exec(html)?.[1]?.trim();
    expect(text?.length ?? 0).toBeGreaterThan(20);
  });

  it("reserves the two-line box and never hides the heading with opacity", () => {
    // Prettier wraps the font shorthand across lines; compare whitespace-normalised.
    const rule = (/\.mms-boot-title\s*\{([^}]*)\}/.exec(html)?.[1] ?? "").replace(/\s+/g, " ");
    expect(rule).toContain("min-height: 56px");
    expect(rule).toContain("font: 900 20px/28px");
    expect(rule).not.toMatch(/opacity:\s*0\b/);
    expect(rule).not.toMatch(/visibility:\s*hidden/);
    // The pulsing animation halves the opacity of the shimmer blocks it covers; the
    // heading must stay fully opaque, so it is not inside an animated wrapper rule.
    expect(html).toMatch(/html\[dir="rtl"\] \.mms-boot-title\s*\{\s*display: none;/);
  });
});
