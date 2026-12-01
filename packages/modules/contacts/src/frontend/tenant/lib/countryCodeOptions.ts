import { COUNTRY_PHONE_RULES, normalizeContactDialCode } from "@mms/contracts";

/** Merge phone dial-code option edits into tenant `{ country, code }` rows. */
export type CountryCodeEntry = { country: string; code: string };

export { normalizeContactDialCode as normalizeDialCode };

const BARE_DIAL_CODE_RE = /^\+?\d+$/;

/** Resolves a `{ country, code }` entry into a clean country label (formatting bare dial codes with country name). */
export function resolveCountryOptionLabel(entry: CountryCodeEntry): string {
  const rawCountry = entry.country.trim();
  if (!rawCountry) return "";
  if (BARE_DIAL_CODE_RE.test(rawCountry)) {
    const normalized = normalizeContactDialCode(rawCountry);
    const match = COUNTRY_PHONE_RULES.find((rule) => rule.code === normalized);
    return match ? `${match.country} (${match.code})` : "";
  }
  return rawCountry;
}

/** Extracts clean, deduplicated country labels from `CountryCodeEntry[]`, omitting bare dial codes. */
export function resolveCountryNameOptions(entries: readonly CountryCodeEntry[]): string[] {
  return Array.from(new Set(entries.map(resolveCountryOptionLabel).filter(Boolean)));
}

/**
 * Applies an EditableSelect dial-code list onto country/code pairs.
 * Keeps country names when a dial code is removed; adds `{ country: code, code }` for new dials.
 */
export function mergeCountryDialCodeOptions(
  current: CountryCodeEntry[],
  nextCodes: string[],
): CountryCodeEntry[] {
  const unique = Array.from(new Set(nextCodes.map(normalizeContactDialCode).filter(Boolean)));
  const uniqueSet = new Set(unique);

  const next = current.map((entry) => {
    const code = normalizeContactDialCode(entry.code);
    if (code && uniqueSet.has(code)) return { country: entry.country, code };
    return { country: entry.country, code: "" };
  });

  for (const code of unique) {
    if (!next.some((entry) => normalizeContactDialCode(entry.code) === code)) {
      next.push({ country: code, code });
    }
  }

  return next.filter((entry) => entry.country.trim().length > 0 || entry.code.trim().length > 0);
}

/**
 * Applies an EditableSelect country-name list onto country/code pairs.
 * Preserves dial codes for known countries; new names get an empty code.
 */
export function mergeCountryNameOptions(
  current: CountryCodeEntry[],
  nextCountries: string[],
): CountryCodeEntry[] {
  const unique = Array.from(new Set(nextCountries.map((name) => name.trim()).filter(Boolean)));
  const currentByLabel = new Map<string, CountryCodeEntry>();
  for (const entry of current) {
    currentByLabel.set(entry.country, entry);
    const resolved = resolveCountryOptionLabel(entry);
    if (resolved && !currentByLabel.has(resolved)) {
      currentByLabel.set(resolved, entry);
    }
  }
  return unique.map((country) => {
    const existing = currentByLabel.get(country);
    return existing ?? { country, code: "" };
  });
}
