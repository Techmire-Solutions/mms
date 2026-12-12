import type { PhoneNumber, WhatsAppStatus } from "./contactEntityTypes.js";
import { dedupeContactPhones } from "./contactPhoneDedup.js";

/** A stored `contact_phones` row as the cleanup reads it. */
export interface StoredContactPhoneRow {
  id: string;
  label: string | null;
  number: string;
  countryCode?: string | null;
  isPrimary?: boolean | null;
  whatsappStatus?: string | null;
}

/** Field values to write back to a kept `contact_phones` row. */
export interface ContactPhoneRowUpdate {
  id: string;
  number: string;
  countryCode: string | null;
  isPrimary: boolean;
  whatsappStatus: string | null;
}

export interface ContactPhoneCleanupPlan {
  deleteIds: string[];
  updates: ContactPhoneRowUpdate[];
}

/**
 * Plans the cleanup of one contact's stored phone rows with the same rules the
 * read path and merge already apply (`dedupeContactPhones`): format variants,
 * `+91`/`+92` cross-prefix copies and doubled digit strings collapse to one row.
 * Returns the row ids to delete and the kept rows whose stored fields change.
 */
export function planContactPhoneCleanup(
  rows: ReadonlyArray<StoredContactPhoneRow>,
  preferredCountryCode = "",
): ContactPhoneCleanupPlan {
  const phones: PhoneNumber[] = rows.map((row) => ({
    id: row.id,
    label: row.label ?? "",
    number: row.number,
    ...(row.countryCode ? { countryCode: row.countryCode } : {}),
    isPrimary: Boolean(row.isPrimary),
    ...(row.whatsappStatus ? { whatsappStatus: row.whatsappStatus as WhatsAppStatus } : {}),
  }));
  const kept = dedupeContactPhones(phones, preferredCountryCode);
  const keptIds = new Set(kept.map((phone) => phone.id));
  const byId = new Map(rows.map((row) => [row.id, row]));

  const updates: ContactPhoneRowUpdate[] = [];
  for (const phone of kept) {
    const original = phone.id ? byId.get(phone.id) : undefined;
    if (!original) continue;
    const next: ContactPhoneRowUpdate = {
      id: original.id,
      number: phone.number,
      countryCode: phone.countryCode ?? null,
      isPrimary: Boolean(phone.isPrimary),
      whatsappStatus: phone.whatsappStatus ?? null,
    };
    const changed =
      next.number !== original.number ||
      next.countryCode !== (original.countryCode ?? null) ||
      next.isPrimary !== Boolean(original.isPrimary) ||
      next.whatsappStatus !== (original.whatsappStatus ?? null);
    if (changed) updates.push(next);
  }

  return {
    deleteIds: rows.filter((row) => !keptIds.has(row.id)).map((row) => row.id),
    updates,
  };
}
