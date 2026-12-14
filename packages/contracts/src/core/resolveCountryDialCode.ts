import { getCountryPhoneRule, normalizeCountryDialCode } from "./phoneCountryRules.js";

/** Lookup row shape tenants configure under Contacts → Setup → country codes. */
export interface CountryDialCodeEntry {
  country: string;
  code: string;
}

function matchConfigured(
  country: string,
  countryCodes: readonly CountryDialCodeEntry[],
  countryCodesMap?: Readonly<Record<string, string>>,
): string {
  const wanted = country.trim().toLowerCase();
  if (!wanted) return "";
  const mapped =
    countryCodesMap &&
    Object.entries(countryCodesMap).find(([name]) => name.trim().toLowerCase() === wanted)?.[1];
  if (mapped) return mapped;
  const row = countryCodes.find((entry) => entry.country.trim().toLowerCase() === wanted);
  if (row?.code) return row.code;
  // Accept ISO-ish aliases ("PK") and a country missing from the tenant list via the
  // shared dial-code catalog.
  return normalizeCountryDialCode(getCountryPhoneRule(country)?.code);
}

/**
 * Resolves the default phone dial code for a workspace.
 *
 * Order: Contacts preference country → workspace (branding) country → first configured
 * code. Country names match case-insensitively, so "pakistan" or a catalog name not in
 * the tenant's list still resolves to +92 instead of whichever code happens to be first.
 */
export function resolveDefaultDialCode(options: {
  preferredCountry?: string | null;
  workspaceCountry?: string | null;
  countryCodes?: readonly CountryDialCodeEntry[] | null;
  countryCodesMap?: Readonly<Record<string, string>> | null;
}): string {
  const countryCodes = (options.countryCodes ?? []).filter(
    (entry): entry is CountryDialCodeEntry =>
      Boolean(entry) && typeof entry.country === "string" && typeof entry.code === "string",
  );
  const countryCodesMap = options.countryCodesMap ?? undefined;
  for (const country of [options.preferredCountry, options.workspaceCountry]) {
    const code = country ? matchConfigured(country, countryCodes, countryCodesMap) : "";
    if (code) return code;
  }
  const firstConfigured = countryCodes.find((entry) => entry.code)?.code;
  if (firstConfigured) return firstConfigured;
  return (countryCodesMap && Object.values(countryCodesMap).find(Boolean)) || "";
}
