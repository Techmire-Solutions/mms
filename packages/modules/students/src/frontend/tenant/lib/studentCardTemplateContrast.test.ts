import { describe, expect, it } from "vitest";
import { getDefaultStudentCardTemplate } from "./studentCardTemplateDefaults";
import { getDefaultStudentCardBackElements } from "./studentCardTemplateBackDefaults";

function parseRgb(color: string): [number, number, number] | null {
  const match = color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number): number => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastOnWhite(color: string): number {
  const rgb = parseRgb(color);
  if (!rgb) return 21;
  const foreground = relativeLuminance(rgb);
  return 1.05 / (foreground + 0.05);
}

describe("student card default template contrast", () => {
  it("keeps every default text color at 4.5:1 or better on white", () => {
    const elements = [
      ...getDefaultStudentCardTemplate().elements,
      ...getDefaultStudentCardBackElements(),
    ];
    for (const element of elements) {
      const color = element.style?.color;
      if (typeof color !== "string") continue;
      expect(contrastOnWhite(color), `${element.id} ${color}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
