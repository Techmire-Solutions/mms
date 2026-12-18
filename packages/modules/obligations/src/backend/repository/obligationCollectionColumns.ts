import { sql } from "drizzle-orm";
import type { ObligationCollection } from "@mms/contracts";
import { obligationCollections } from "@mms/db/schema";

/** Commission snapshot columns, selected alongside every collection read. */
export const COLLECTION_COMMISSION_SELECT = {
  commissionApplied: obligationCollections.commissionApplied,
  commissionPercentage: obligationCollections.commissionPercentage,
  commissionAccountId: obligationCollections.commissionAccountId,
};

/** Upsert `SET` for the commission snapshot (the use case has already resolved it server-side). */
export const COLLECTION_COMMISSION_UPSERT_SET = {
  commissionApplied: sql`excluded.commission_applied`,
  commissionPercentage: sql`excluded.commission_percentage`,
  commissionAccountId: sql`excluded.commission_account_id`,
};

/**
 * Insert values for the commission snapshot. A record that is not flagged as applied stores no
 * snapshot, which is what `obligation_collections_commission_chk` requires.
 */
export function collectionCommissionInsertValues(record: ObligationCollection) {
  const applied = record.commission_applied === true;
  return {
    commissionApplied: applied,
    commissionPercentage:
      applied && record.commission_percentage != null ? String(record.commission_percentage) : null,
    commissionAccountId: applied ? (record.commission_account_id ?? null) : null,
  };
}

/** Maps the stored snapshot to the API record fields. */
export function collectionCommissionRecordFields(row: {
  commissionApplied: boolean;
  commissionPercentage: string | null;
  commissionAccountId: string | null;
}): Pick<
  ObligationCollection,
  "commission_applied" | "commission_percentage" | "commission_account_id"
> {
  return {
    commission_applied: row.commissionApplied,
    commission_percentage:
      row.commissionPercentage == null ? null : Number(row.commissionPercentage),
    commission_account_id: row.commissionAccountId ?? null,
  };
}

/**
 * The editable surface of a collection, shared by the single and bulk save paths.
 *
 * `deleted_at` / `deleted_by` / `deletion_reason` are deliberately **absent**: a save must never
 * be able to archive or resurrect a receipt. Archiving and restoring have their own endpoints,
 * and each posts the matching ledger lifecycle entry — a bulk upsert that cleared `deleted_at`
 * used to resurrect an archived receipt and then post a *second* reversal of the same original
 * entry, leaving the tenant's ledger negative for a receipt the UI showed as received.
 */
export const COLLECTION_UPSERT_SET = {
  receiptNo: sql`excluded.receipt_no`,
  receivedDate: sql`excluded.received_date`,
  senderId: sql`excluded.sender_id`,
  referenceId: sql`excluded.reference_id`,
  amount: sql`excluded.amount`,
  currencyId: sql`excluded.currency_id`,
  paymentMode: sql`excluded.payment_mode`,
  obligationTypeId: sql`excluded.obligation_type_id`,
  mujtahidRepresentativeId: sql`excluded.mujtahid_representative_id`,
  debitAccountId: sql`excluded.debit_account_id`,
  ...COLLECTION_COMMISSION_UPSERT_SET,
  receivedBy: sql`excluded.received_by`,
  version: sql`${obligationCollections.version} + 1`,
  updatedAt: sql`now()`,
};
