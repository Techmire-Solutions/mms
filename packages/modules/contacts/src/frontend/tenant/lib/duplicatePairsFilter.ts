import {
  applyTitleCaseToContact,
  getDuplicateConfidenceBadgeStyle,
  mergeContacts,
  sanitizeMergedContactForWrite,
  type AppTranslationKey,
  type Contact,
  type ContactPreferences,
} from "@mms/contracts";
import { DUPLICATE_REASON_I18N } from "@mms/fe-core/lib/contactI18n";
import type { DuplicatePair } from "./duplicateDetectionTypes.js";

export type DuplicateTierFilter = "all" | "high" | "medium" | "low";

export function mapDuplicatePairToViewModel(
  pair: {
    id: string;
    confidence: number;
    reasonKey: keyof typeof DUPLICATE_REASON_I18N;
    contacts: [Contact, Contact];
  },
  t: (key: AppTranslationKey, params?: Record<string, string | number>) => string,
): DuplicatePair {
  const i18nKey = DUPLICATE_REASON_I18N[pair.reasonKey];
  return {
    id: pair.id,
    confidence: pair.confidence,
    reason: i18nKey ? t(i18nKey) : pair.reasonKey,
    contacts: pair.contacts,
  };
}

export function computeDuplicateTierCounts(
  pairs: readonly DuplicatePair[],
  prefs: Partial<ContactPreferences>,
): { all: number; high: number; medium: number; low: number } {
  let high = 0;
  let medium = 0;
  let low = 0;
  for (const pair of pairs) {
    const { labelTier } = getDuplicateConfidenceBadgeStyle(pair.confidence, prefs);
    if (labelTier === "high") high += 1;
    else if (labelTier === "medium") medium += 1;
    else low += 1;
  }
  return { all: pairs.length, high, medium, low };
}

export function filterDuplicatePairs(
  pairs: readonly DuplicatePair[],
  tierFilter: DuplicateTierFilter,
  searchQuery: string,
  prefs: Partial<ContactPreferences>,
): DuplicatePair[] {
  const query = searchQuery.trim().toLowerCase();
  return pairs.filter((pair) => {
    if (tierFilter !== "all") {
      const { labelTier } = getDuplicateConfidenceBadgeStyle(pair.confidence, prefs);
      if (labelTier !== tierFilter) return false;
    }
    if (!query) return true;
    return pair.contacts.some((contact) => {
      const name =
        `${contact.name || ""} ${contact.firstName || ""} ${contact.lastName || ""}`.toLowerCase();
      if (name.includes(query)) return true;
      if ((contact.cnic || "").toLowerCase().includes(query)) return true;
      if ((contact.phones || []).some((p) => p.number.includes(query))) return true;
      return (contact.emails || []).some((e) => e.address.toLowerCase().includes(query));
    });
  });
}

export function buildMergedContactWritePayload(
  keep: Contact,
  other: Contact,
  fieldConfigVersion: number | string,
  customMerged?: Contact,
): Contact {
  const sanitized = sanitizeMergedContactForWrite(
    (customMerged ?? mergeContacts(keep, other)) as Record<string, unknown>,
  ) as Contact;
  const titled = applyTitleCaseToContact(sanitized) as Contact;
  return { ...titled, _blueprintId: String(fieldConfigVersion) } as Contact;
}
