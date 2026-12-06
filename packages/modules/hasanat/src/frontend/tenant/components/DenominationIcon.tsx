import {
  Crown,
  Gem,
  Gift,
  Heart,
  Medal,
  Sparkles,
  Star,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { AppTranslationKey } from "@mms/contracts";

/**
 * Semantic icon names stored in `Denomination.icon`.
 *
 * The column is a free-form string so older tenants still hold emoji values
 * (`"⭐"`, `"👑"`, …). `normalizeDenominationIcon` maps those legacy values to a
 * semantic name and the component renders a Lucide SVG; emoji are never used as
 * UI icons (`mms-ui-ux-design` §8, ui-ux-pro-max checklist).
 */
export const DENOMINATION_ICON_NAMES = [
  "Star",
  "Sparkles",
  "Gem",
  "Crown",
  "Trophy",
  "Medal",
  "Heart",
  "Gift",
] as const;

export type DenominationIconName = (typeof DENOMINATION_ICON_NAMES)[number];

/** Localized accessible names for the icon picker. */
export const DENOMINATION_ICON_LABEL_KEYS: Record<DenominationIconName, AppTranslationKey> = {
  Star: "hasanat.denominations.icons.star",
  Sparkles: "hasanat.denominations.icons.sparkles",
  Gem: "hasanat.denominations.icons.gem",
  Crown: "hasanat.denominations.icons.crown",
  Trophy: "hasanat.denominations.icons.trophy",
  Medal: "hasanat.denominations.icons.medal",
  Heart: "hasanat.denominations.icons.heart",
  Gift: "hasanat.denominations.icons.gift",
};

const ICONS: Record<DenominationIconName, LucideIcon> = {
  Star,
  Sparkles,
  Gem,
  Crown,
  Trophy,
  Medal,
  Heart,
  Gift,
};

/** Emoji values written before the icon set became semantic. */
const LEGACY_EMOJI_ICONS: Record<string, DenominationIconName> = {
  "⭐": "Star",
  "🌟": "Sparkles",
  "✨": "Sparkles",
  "💎": "Gem",
  "👑": "Crown",
  "🏆": "Trophy",
  "🎖": "Medal",
  "🎖️": "Medal",
  "📿": "Heart",
};

export function normalizeDenominationIcon(value: string | null | undefined): DenominationIconName {
  if (!value) return "Star";
  if ((DENOMINATION_ICON_NAMES as readonly string[]).includes(value)) {
    return value as DenominationIconName;
  }
  return LEGACY_EMOJI_ICONS[value] ?? "Star";
}

export interface DenominationIconProps {
  /** Stored icon value; semantic name, legacy emoji, or empty. */
  name: string | null | undefined;
  className?: string;
}

/** Decorative Lucide icon for a denomination — always paired with its name. */
export function DenominationIcon({ name, className }: DenominationIconProps): React.JSX.Element {
  const Icon = ICONS[normalizeDenominationIcon(name)];
  return <Icon className={className} aria-hidden="true" />;
}
