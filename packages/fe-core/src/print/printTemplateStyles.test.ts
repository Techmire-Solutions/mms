import { describe, expect, it } from "vitest";
import {
  PRINT_AMBER_DEEP,
  PRINT_BLUE_DEEP,
  PRINT_COLORS,
  PRINT_EMERALD,
  PRINT_EMERALD_DEEP,
  PRINT_GREEN_SUCCESS,
  PRINT_LABEL,
  PRINT_NEUTRAL_PALETTE,
  PRINT_RED_DANGER,
  PRINT_SECTION_NOTE,
  PRINT_SLATE_DARK,
  PRINT_SLATE_MEDIUM,
} from "./printTemplateStyles";

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number): number => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastOnWhite(color: string): number {
  return 1.05 / (luminance(parseHex(color)) + 0.05);
}

describe("print template text colours", () => {
  it("keeps every default text token at 4.5:1 or better on paper", () => {
    const textTokens: Record<string, string> = {
      "PRINT_COLORS.black": PRINT_COLORS.black,
      "PRINT_COLORS.darkGray": PRINT_COLORS.darkGray,
      "PRINT_COLORS.mediumGray": PRINT_COLORS.mediumGray,
      "PRINT_COLORS.lightGray": PRINT_COLORS.lightGray,
      "PRINT_COLORS.slateMedium": PRINT_COLORS.slateMedium,
      "PRINT_COLORS.slateLight": PRINT_COLORS.slateLight,
      "PRINT_COLORS.accentAmber": PRINT_COLORS.accentAmber,
      "PRINT_COLORS.successGreen": PRINT_COLORS.successGreen,
      "PRINT_COLORS.emeraldGreen": PRINT_COLORS.emeraldGreen,
      "PRINT_COLORS.dangerRed": PRINT_COLORS.dangerRed,
      "PRINT_NEUTRAL.text": PRINT_NEUTRAL_PALETTE.text,
      "PRINT_NEUTRAL.muted": PRINT_NEUTRAL_PALETTE.muted,
      "PRINT_NEUTRAL.caption": PRINT_NEUTRAL_PALETTE.caption,
      "PRINT_NEUTRAL.subcaption": PRINT_NEUTRAL_PALETTE.subcaption,
      "PRINT_NEUTRAL.body": PRINT_NEUTRAL_PALETTE.body,
      "PRINT_NEUTRAL.emphasis": PRINT_NEUTRAL_PALETTE.emphasis,
      "PRINT_NEUTRAL.label": PRINT_NEUTRAL_PALETTE.label,
      "PRINT_NEUTRAL.labelLight": PRINT_NEUTRAL_PALETTE.labelLight,
      "PRINT_NEUTRAL.placeholder": PRINT_NEUTRAL_PALETTE.placeholder,
      PRINT_EMERALD,
      PRINT_EMERALD_DEEP,
      PRINT_GREEN_SUCCESS,
      PRINT_BLUE_DEEP,
      PRINT_RED_DANGER,
      PRINT_AMBER_DEEP,
      PRINT_SLATE_DARK,
      PRINT_SLATE_MEDIUM,
      PRINT_SECTION_NOTE,
      PRINT_LABEL,
    };

    for (const [name, color] of Object.entries(textTokens)) {
      expect(contrastOnWhite(color), `${name} ${color}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
