import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Users } from "lucide-react";
import { StatCard } from "@mms/fe-core/components/StatCard";
import { resolveAccent } from "@mms/fe-core/components/statCardAccent";
import { SEMANTIC_BG, SEMANTIC_TEXT } from "@mms/fe-core/ui/semanticTone";

describe("statCardAccent resolveAccent", () => {
  it("resolves default accent to primary when omitted", () => {
    const accent = resolveAccent();
    expect(accent.iconBg).toBe(SEMANTIC_BG.primary);
    expect(accent.iconText).toBe(SEMANTIC_TEXT.primary);
  });

  it("resolves semantic tones properly", () => {
    expect(resolveAccent("success").iconBg).toBe(SEMANTIC_BG.success);
    expect(resolveAccent("destructive").iconBg).toBe(SEMANTIC_BG.destructive);
    expect(resolveAccent("warning").iconBg).toBe(SEMANTIC_BG.warning);
    expect(resolveAccent("info").iconBg).toBe(SEMANTIC_BG.info);
    expect(resolveAccent("secondary").iconBg).toBe(SEMANTIC_BG.secondary);
    expect(resolveAccent("muted").iconBg).toBe(SEMANTIC_BG.mutedSolid);
  });

  it("handles color aliases correctly", () => {
    expect(resolveAccent("emerald").iconBg).toBe(SEMANTIC_BG.success);
    expect(resolveAccent("rose").iconBg).toBe(SEMANTIC_BG.destructive);
    expect(resolveAccent("amber").iconBg).toBe(SEMANTIC_BG.warning);
    expect(resolveAccent("purple").iconBg).toBe(SEMANTIC_BG.secondary);
  });
});

describe("StatCard Component", () => {
  it("renders label, value, and subtitle correctly", () => {
    const html = renderToStaticMarkup(
      <StatCard
        label="Total Students"
        value={1250}
        sub="+12 this week"
        icon={Users}
        accent="primary"
      />,
    );

    expect(html).toContain("Total Students");
    expect(html).toContain("1,250");
    expect(html).toContain("+12 this week");
    // Ensure no ms-0.5 offset on icon container
    expect(html).not.toContain("ms-0.5");
  });

  it("renders trend percentage and indicator", () => {
    const html = renderToStaticMarkup(<StatCard label="Attendance" value="94%" trend={5} />);

    expect(html).toContain("5%");
  });

  it("handles compact variant", () => {
    const html = renderToStaticMarkup(
      <StatCard
        label="Compact Metric"
        value="42"
        variant="compact"
        icon={Users}
        accent="secondary"
      />,
    );

    expect(html).toContain("Compact Metric");
    expect(html).toContain("42");
    // Ensure no ms-0.5 offset on icon container
    expect(html).not.toContain("ms-0.5");
  });

  it("lets a compact label wrap to two lines instead of ellipsizing", () => {
    // 2026-11-04 review (UX-02): compact KPI labels were `truncate`, so long
    // localized labels were unreadable at 1024/375. They now wrap and keep the
    // full text as a tooltip/title fallback.
    const html = renderToStaticMarkup(
      <StatCard label="New this period" value="12" variant="compact" />,
    );

    expect(html).toContain("line-clamp-2");
    expect(html).toContain("break-words");
    expect(html).not.toMatch(/tracking-wide[^"]*truncate/);
    expect(html).toContain('title="New this period"');
  });

  it("exposes the full subtitle when the compact card truncates it", () => {
    const html = renderToStaticMarkup(
      <StatCard label="API latency" value="12 ms" sub="Average latency: 12 ms" variant="compact" />,
    );

    expect(html).toContain('title="Average latency: 12 ms"');
  });

  it("hides the decorative compact icon below xl so the label keeps the card width", () => {
    // 2026-12-06 round 3: at 1024 the icon + sparkline + trend left ~4px for the
    // label, which broke "Madrasas" into one letter per line. Decorative chrome
    // returns at xl, where the 3-up cards have room.
    const html = renderToStaticMarkup(
      <StatCard label="Total enrollments" value={0} variant="compact" icon={Users} />,
    );

    const doc = new DOMParser().parseFromString(html, "text/html");
    const iconBox = [...doc.querySelectorAll('[aria-hidden="true"]')].find((element) =>
      element.className.includes("xl:flex"),
    );
    expect(iconBox?.className).toContain("hidden");
    expect(iconBox?.className).toContain("xl:flex");
  });

  it("hides the compact sparkline and trend period below xl so the label stays readable", () => {
    const html = renderToStaticMarkup(
      <StatCard
        label="Madrasas"
        value={231}
        variant="compact"
        trend={12}
        trendLabel="vs prior period"
        sparklineData={[1, 2, 3]}
      />,
    );

    expect(html).toContain("hidden xl:block");
    expect(html).toContain("hidden text-2xs");
    expect(html).toContain('title="vs prior period"');
  });

  it("supports interactive button mode with aria-pressed", () => {
    const html = renderToStaticMarkup(
      <StatCard label="Interactive Card" value="100" onClick={() => {}} isActive={true} />,
    );

    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('type="button"');
  });

  it("given the compact variant, should fill its grid cell so a wrapped label does not leave a ragged row", () => {
    // Arrange
    const html = renderToStaticMarkup(
      <StatCard variant="compact" label="Potential Duplicates" value={0} icon={Users} />,
    );

    // Act
    const wrapper = new DOMParser().parseFromString(html, "text/html").body.firstElementChild;
    const card = wrapper?.firstElementChild;

    // Assert
    expect(wrapper?.classList.contains("h-full")).toBe(true);
    expect(card?.classList.contains("h-full")).toBe(true);
  });
});
