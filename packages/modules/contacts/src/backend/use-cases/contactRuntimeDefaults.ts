import { getRequestTenant } from "@mms/be-core/http";
import { loadContactLookupKind } from "./contactLookupsService.js";
import { loadContactPreferences } from "./contactPreferencesService.js";
import { getWorkspaceBranding } from "../deps.js";
import { resolveDefaultDialCode, type RelationshipPair } from "@mms/contracts";

export interface ContactRuntimeDefaults {
  defaultPhoneCountryCode: string;
  phoneLabel: string;
  emailLabel: string;
  /** Raw country-code rows the write context threads into `prepareContactRecord`. */
  countryCodes: readonly unknown[];
  /** Preferences-derived pairs threaded into relationship inference. */
  relationshipPairs: RelationshipPair[];
}

function firstString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function firstCollectionString(rows: unknown[] | null): string {
  return firstString(rows?.[0]);
}

/** Case-insensitive country → dial code (shared resolver; see `resolveDefaultDialCode`). */
export function resolveDefaultPhoneCountryCode(
  countryCodes: unknown,
  defaultCountry: string,
  workspaceCountry = "",
): string {
  const rows = Array.isArray(countryCodes)
    ? countryCodes.filter(
        (entry): entry is { country: string; code: string } =>
          Boolean(entry) &&
          typeof entry === "object" &&
          typeof (entry as { country?: unknown }).country === "string" &&
          typeof (entry as { code?: unknown }).code === "string",
      )
    : [];
  return resolveDefaultDialCode({
    preferredCountry: defaultCountry,
    workspaceCountry,
    countryCodes: rows,
  });
}

export async function loadContactRuntimeDefaults(): Promise<ContactRuntimeDefaults> {
  const tenant = getRequestTenant();
  const [countryCodes, phoneLabels, emailLabels, preferences, branding] = await Promise.all([
    loadContactLookupKind("countryCodes"),
    loadContactLookupKind("phoneLabels"),
    loadContactLookupKind("emailLabels"),
    loadContactPreferences(),
    tenant ? getWorkspaceBranding(tenant) : Promise.resolve(null),
  ]);

  return {
    defaultPhoneCountryCode: resolveDefaultPhoneCountryCode(
      countryCodes as unknown[],
      preferences?.defaultCountry?.trim() ?? "",
      branding?.country?.trim() ?? "",
    ),
    phoneLabel: firstCollectionString(phoneLabels as unknown[]),
    emailLabel: firstCollectionString(emailLabels as unknown[]),
    countryCodes: (countryCodes ?? []) as unknown[],
    relationshipPairs: preferences?.relationshipPairs ?? [],
  };
}
