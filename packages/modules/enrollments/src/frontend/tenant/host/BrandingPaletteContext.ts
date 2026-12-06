import type { BrandingChartPaletteHex } from "@mms/contracts";
import { getBrandingChartPalette } from "@mms/fe-core/ui/brandingChartPalette";
import { getEnrollmentsHost } from "../host.js";

interface BrandingPaletteHost {
  useBrandPalette?: (...args: unknown[]) => BrandingChartPaletteHex;
}

const host = () =>
  (getEnrollmentsHost() as { BrandingPaletteContext?: BrandingPaletteHost }).BrandingPaletteContext;

export function useBrandPalette(): BrandingChartPaletteHex {
  const fn = host()?.useBrandPalette;
  return typeof fn === "function" ? fn() : getBrandingChartPalette();
}

export const BrandingPaletteContext = {
  useBrandPalette,
};

export default BrandingPaletteContext;
