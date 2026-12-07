import { z } from "zod";
import {
  BRANDING_FOOTER_MAX,
  BRANDING_NAME_MAX,
  BRANDING_SOCIAL_PLATFORMS,
  BRANDING_TAGLINE_MAX,
} from "./brandingSettingsTypes.js";
import {
  PLATFORM_BRANDING_ASSET_URL_MAX,
  PLATFORM_BRANDING_CONSOLE_TITLE_MAX,
} from "./platformBrandingTypes.js";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function isAllowedAssetUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  return /^https?:\/\//i.test(trimmed);
}

/** Strict partial update body for `PUT /api/platform/branding`. */
export const platformBrandingUpdateSchema = z
  .object({
    productName: z.string().max(BRANDING_NAME_MAX).optional(),
    consoleTitle: z.string().max(PLATFORM_BRANDING_CONSOLE_TITLE_MAX).optional(),
    tagline: z.string().max(BRANDING_TAGLINE_MAX).optional(),
    primaryColor: z.string().regex(HEX_COLOR, "Expected a #RRGGBB colour").optional(),
    secondaryColor: z.string().regex(HEX_COLOR, "Expected a #RRGGBB colour").optional(),
    cornerStyle: z.string().max(32).optional(),
    logoUrl: z
      .string()
      .max(PLATFORM_BRANDING_ASSET_URL_MAX)
      .refine(isAllowedAssetUrl, "Invalid asset URL")
      .optional(),
    faviconUrl: z
      .string()
      .max(PLATFORM_BRANDING_ASSET_URL_MAX)
      .refine(isAllowedAssetUrl, "Invalid asset URL")
      .optional(),
    footerText: z.string().max(BRANDING_FOOTER_MAX).optional(),
    email: z.string().max(255).or(z.literal("")).optional(),
    phone: z.string().max(40).optional(),
    website: z.string().max(255).optional(),
    legalName: z.string().max(BRANDING_NAME_MAX).optional(),
    registrationNumber: z.string().max(80).optional(),
    addressLine1: z.string().max(200).optional(),
    addressLine2: z.string().max(200).optional(),
    city: z.string().max(100).optional(),
    region: z.string().max(100).optional(),
    postalCode: z.string().max(40).optional(),
    country: z.string().max(100).optional(),
    socialLinks: z
      .array(
        z
          .object({
            platform: z
              .string()
              .max(40)
              .refine(
                (value) => (BRANDING_SOCIAL_PLATFORMS as readonly string[]).includes(value),
                "Unsupported social platform",
              ),
            url: z.string().max(500),
          })
          .strict(),
      )
      .max(8)
      .optional(),
  })
  .strict();

export type PlatformBrandingUpdateInput = z.infer<typeof platformBrandingUpdateSchema>;
