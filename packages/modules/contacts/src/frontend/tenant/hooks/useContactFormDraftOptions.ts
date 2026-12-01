import { useCallback, useMemo, useState } from "react";
import {
  mergeCountryDialCodeOptions,
  mergeCountryNameOptions,
  normalizeDialCode,
  resolveCountryNameOptions,
  type CountryCodeEntry,
} from "@mms/mod-contacts/frontend/tenant/lib/countryCodeOptions";
import { buildOptionDefaults } from "./contactFormDraftUtils.js";

export function useContactFormDraftOptions({
  phoneLabels,
  emailLabels,
  addressLabels,
  socialPlatforms,
  relationshipOptions,
  educationDegrees,
  employmentTypes,
  skillCategories,
  skillProficiencies,
  defaultCountryCode,
  countryCodes,
  defaultCountry,
  updateCountryCodes,
}: {
  phoneLabels: string[];
  emailLabels: string[];
  addressLabels: string[];
  socialPlatforms: string[];
  relationshipOptions: string[];
  educationDegrees?: string[];
  employmentTypes?: string[];
  skillCategories?: string[];
  skillProficiencies?: string[];
  defaultCountryCode: string;
  countryCodes: CountryCodeEntry[];
  defaultCountry: string;
  updateCountryCodes: (next: CountryCodeEntry[]) => void;
}) {
  const optionDefaults = useMemo(
    () =>
      buildOptionDefaults({
        phoneLabels,
        emailLabels,
        addressLabels,
        socialPlatforms,
        relationshipOptions,
        educationDegrees,
        employmentTypes,
        skillCategories,
        skillProficiencies,
        defaultPhoneCountryCode: defaultCountryCode,
      }),
    [
      phoneLabels,
      emailLabels,
      addressLabels,
      socialPlatforms,
      relationshipOptions,
      educationDegrees,
      employmentTypes,
      skillCategories,
      skillProficiencies,
      defaultCountryCode,
    ],
  );

  const [localCountryCodes, setLocalCountryCodes] = useState<CountryCodeEntry[]>(countryCodes);
  const [prevCountryCodes, setPrevCountryCodes] = useState<CountryCodeEntry[]>(countryCodes);
  const [removedDefaultCountry, setRemovedDefaultCountry] = useState(false);
  const [removedDefaultDialCode, setRemovedDefaultDialCode] = useState(false);

  if (prevCountryCodes !== countryCodes) {
    setPrevCountryCodes(countryCodes);
    setLocalCountryCodes(countryCodes);
  }

  const countryCodeOptions = useMemo(() => {
    const list = (localCountryCodes || [])
      .map((countryItem) => normalizeDialCode(countryItem.code))
      .filter(Boolean);
    const fallback = removedDefaultDialCode ? "" : normalizeDialCode(defaultCountryCode);
    return Array.from(new Set([fallback, ...list].filter(Boolean)));
  }, [localCountryCodes, defaultCountryCode, removedDefaultDialCode]);

  const countryOptions = useMemo(() => {
    const names = resolveCountryNameOptions(localCountryCodes || []);
    const fallback = removedDefaultCountry ? "" : defaultCountry;
    return Array.from(new Set([fallback, ...names].filter(Boolean)));
  }, [localCountryCodes, defaultCountry, removedDefaultCountry]);

  const updateCountryOptions = useCallback(
    (nextCountries: string[]) => {
      if (defaultCountry && !nextCountries.includes(defaultCountry)) {
        setRemovedDefaultCountry(true);
      }
      const nextEntries = mergeCountryNameOptions(localCountryCodes, nextCountries);
      setLocalCountryCodes(nextEntries);
      updateCountryCodes(nextEntries);
    },
    [localCountryCodes, defaultCountry, updateCountryCodes],
  );

  const updateDialCodeOptions = useCallback(
    (nextCodes: string[]) => {
      const normalizedDefault = normalizeDialCode(defaultCountryCode);
      if (normalizedDefault && !nextCodes.map(normalizeDialCode).includes(normalizedDefault)) {
        setRemovedDefaultDialCode(true);
      }
      const nextEntries = mergeCountryDialCodeOptions(localCountryCodes, nextCodes);
      setLocalCountryCodes(nextEntries);
      updateCountryCodes(nextEntries);
    },
    [localCountryCodes, defaultCountryCode, updateCountryCodes],
  );

  return {
    optionDefaults,
    countryCodeOptions,
    countryOptions,
    updateCountryOptions,
    updateDialCodeOptions,
  };
}
