/**
 * @file obligationsCommissionFields.ts
 * @description Receipt-level commission snapshot fields, kept apart from the Setup schemas so the
 * module manifest (on the boot path) does not pull the commission catalogue into the first load.
 */
import { z } from "zod";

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
