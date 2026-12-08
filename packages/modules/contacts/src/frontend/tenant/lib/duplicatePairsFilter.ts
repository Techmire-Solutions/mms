import {
  applyTitleCaseToContact,
  computeContactDuplicateTierCounts,
  getDuplicateConfidenceBadgeStyle,
  mergeContacts,
  sanitizeMergedContactForWrite,
  type AppTranslationKey,
  type Contact,
  type ContactPreferences,
  type ContactsDuplicateTierCounts,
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
): ContactsDuplicateTierCounts {
  return computeContactDuplicateTierCounts(pairs, prefs);
}

export function adjustDuplicateTierCounts(
  current: ContactsDuplicateTierCounts,
  removedPairs: ReadonlyArray<{ confidence?: number }>,
  prefs: Partial<ContactPreferences>,
): ContactsDuplicateTierCounts {
  if (removedPairs.length === 0) return current;
  let { all, high, medium, low } = current;
  for (const pair of removedPairs) {
    all = Math.max(0, all - 1);
    const { labelTier } = getDuplicateConfidenceBadgeStyle(pair.confidence ?? 0, prefs);
    if (labelTier === "high") high = Math.max(0, high - 1);
    else if (labelTier === "medium") medium = Math.max(0, medium - 1);
    else low = Math.max(0, low - 1);
  }
  return { all, high, medium, low };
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
