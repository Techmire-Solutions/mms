/** Platform (apex) white-label branding contracts, defaults, and update schema. */
import { DEFAULT_BRANDING_CORNER_STYLE, type BrandingCornerStyle } from "./brandingCornerStyle.js";
import { DEFAULT_BRANDING_SETTINGS, type BrandingSocialLink } from "./brandingSettingsTypes.js";

/** Console-title cap (short product subtitle, e.g. "Platform Console"). */
export const PLATFORM_BRANDING_CONSOLE_TITLE_MAX = 60;

/** Asset URL cap (uploaded relative path or absolute https URL). */
export const PLATFORM_BRANDING_ASSET_URL_MAX = 2048;

/**
 * Instance-level branding for the SaaS operator's own console and apex pages.
 * Mirrors {@link BrandingSettings} but names the product (`productName`) and adds
 * a `consoleTitle`, so a white-label install never implies a "madrasa".
 */
export interface PlatformBrandingSettings {
  /** Public product name shown in the console shell and apex auth pages. */
  productName: string;
  /** Subtitle shown next to the product name (defaults to "Platform Console"). */
  consoleTitle: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  cornerStyle: BrandingCornerStyle;
  logoUrl: string;
  faviconUrl: string;
  footerText: string;
  email: string;
  phone: string;
  website: string;
  legalName: string;
  registrationNumber: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  socialLinks: BrandingSocialLink[];
  updatedAt?: string;
}

/** Fields safe to expose on the unauthenticated apex entry routes. */
export type PublicPlatformBranding = Pick<
  PlatformBrandingSettings,
  | "productName"
  | "consoleTitle"
  | "tagline"
  | "logoUrl"
  | "faviconUrl"
  | "primaryColor"
  | "secondaryColor"
  | "cornerStyle"
  | "footerText"
>;

/** Identity fields (branding tab) — everything except theme colours/footer. */
export const PLATFORM_BRANDING_IDENTITY_FIELD_KEYS = [
  "productName",
  "consoleTitle",
  "tagline",
  "logoUrl",
  "faviconUrl",
  "email",
  "phone",
  "website",
  "legalName",
  "registrationNumber",
  "addressLine1",
  "addressLine2",
  "city",
  "region",
  "postalCode",
  "country",
  "socialLinks",
] as const satisfies readonly (keyof PlatformBrandingSettings)[];

/** Appearance fields (theme tab). */
export const PLATFORM_BRANDING_THEME_FIELD_KEYS = [
  "primaryColor",
  "secondaryColor",
  "cornerStyle",
  "footerText",
] as const satisfies readonly (keyof PlatformBrandingSettings)[];

/** Authoritative platform branding defaults — MMS gold/brown, no assumption of a name. */
export const DEFAULT_PLATFORM_BRANDING: PlatformBrandingSettings = {
  productName: "",
  consoleTitle: "",
  tagline: "",
  primaryColor: DEFAULT_BRANDING_SETTINGS.primaryColor,
  secondaryColor: DEFAULT_BRANDING_SETTINGS.secondaryColor,
  cornerStyle: DEFAULT_BRANDING_CORNER_STYLE,
  logoUrl: "",
  faviconUrl: "",
  footerText: "",
  email: "",
  phone: "",
  website: "",
  legalName: "",
  registrationNumber: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  region: "",
  postalCode: "",
  country: "",
  socialLinks: [],
};

export type { PlatformBrandingUpdateInput } from "./platformBrandingSchemas.js";
