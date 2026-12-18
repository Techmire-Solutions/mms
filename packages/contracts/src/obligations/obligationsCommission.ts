/**
 * @file obligationsCommission.ts
 * @description Contact-wise commission for obligation receipts: the Setup rows (one commission %
 * and ledger account per reference contact), the receipt-level snapshot fields, and the pure
 * split rule shared by the ledger posting and the entry form preview.
 */
import { z } from "zod";

/** Upper bound on one commission save; matches the shared bulk id-list ceiling. */
export const OBLIGATION_COMMISSIONS_MAX_BATCH = 500;

/**
 * One reference contact's commission configuration.
 *
 * `percentage` is strictly positive: "no commission" is the absence of a row, so the entry form
 * never asks "Apply commission?" for a contact whose rate is zero. `account_id` is the ledger
 * account the commission is credited to (typically a "Commission payable" liability for that
 * contact) and is mandatory, because a commission with nowhere to post cannot balance.
 */
export const obligationContactCommissionRecordSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    contact_id: z.string().trim().min(1).max(64),
    percentage: z.number().gt(0).max(100),
    account_id: z.string().trim().min(1).max(64),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .strict();

export type ObligationContactCommission = z.infer<typeof obligationContactCommissionRecordSchema>;

/** PUT body: upserts by id; a contact may appear at most once per save. */
export const obligationContactCommissionListSchema = z
  .array(obligationContactCommissionRecordSchema)
  .max(OBLIGATION_COMMISSIONS_MAX_BATCH)
  .superRefine((rows, ctx) => {
    const seen = new Set<string>();
    rows.forEach((row, index) => {
      const key = row.contact_id.trim();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "contact_id"],
          message: "Each contact can have only one commission rate",
        });
      }
      seen.add(key);
    });
  });

/**
 * Receipt-level commission fields.
 *
 * `commission_applied` is the user's Yes/No answer. The percentage and account are a **server
 * snapshot** of the reference contact's configuration at the time commission was applied: the
 * client may echo them but the server overwrites them, and later Setup changes never re-split a
 * posted receipt.
 */
export const obligationCollectionCommissionFields = {
  commission_applied: z.boolean().optional(),
  commission_percentage: z.number().min(0).max(100).nullable().optional(),
  commission_account_id: z.string().nullable().optional(),
};

/**
 * Splits a receipt (in integer cents) into the commission share and the remainder that the
 * wakala distributes. The commission rounds half-up to the nearest cent and is clamped to the
 * receipt, so `commissionCents + remainderCents === totalCents` for every positive total.
 * A missing, zero, negative or non-finite percentage yields zero commission.
 */
export function splitObligationCommissionCents(
  totalCents: number,
  percentage: number | null | undefined,
): { commissionCents: number; remainderCents: number } {
  const total = Number.isFinite(totalCents) ? Math.max(0, Math.trunc(totalCents)) : 0;
  const rate = typeof percentage === "number" && Number.isFinite(percentage) ? percentage : 0;
  if (total === 0 || rate <= 0) return { commissionCents: 0, remainderCents: total };
  const commissionCents = Math.min(total, Math.round((total * rate) / 100));
  return { commissionCents, remainderCents: total - commissionCents };
}

/** The positive-rate commission row configured for a reference contact, or `null`. */
export function findObligationContactCommission<
  T extends { contact_id: string; percentage: number },
>(commissions: readonly T[], contactId: string | null | undefined): T | null {
  const key = (contactId ?? "").trim();
  if (!key) return null;
  return commissions.find((row) => row.contact_id.trim() === key && row.percentage > 0) ?? null;
}
