import { and, eq, sql } from "drizzle-orm";
import type { ObligationContactCommission } from "@mms/contracts";
import { obligationContactCommissions } from "@mms/db/schema";
import { withTenant, withTenantRead } from "@mms/db/context";

type CommissionRow = typeof obligationContactCommissions.$inferSelect;

const COMMISSION_SELECT = {
  id: obligationContactCommissions.id,
  workspaceSubdomain: obligationContactCommissions.workspaceSubdomain,
  contactId: obligationContactCommissions.contactId,
  percentage: obligationContactCommissions.percentage,
  accountId: obligationContactCommissions.accountId,
  createdAt: obligationContactCommissions.createdAt,
  updatedAt: obligationContactCommissions.updatedAt,
};

export function obligationCommissionRowToRecord(row: CommissionRow): ObligationContactCommission {
  return {
    id: row.id,
    contact_id: row.contactId,
    percentage: Number(row.percentage),
    account_id: row.accountId,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

export async function listObligationContactCommissions(
  tenant: string,
): Promise<ObligationContactCommission[]> {
  const subdomain = tenant.trim().toLowerCase();
  return withTenantRead(subdomain, async (tx) => {
    const rows = await tx
      .select(COMMISSION_SELECT)
      .from(obligationContactCommissions)
      .where(eq(obligationContactCommissions.workspaceSubdomain, subdomain));
    return rows.map(obligationCommissionRowToRecord);
  });
}

/**
 * Upserts commission rows by `(workspace, id)`. Rows absent from `records` are left untouched
 * (bulk PUT never wipes). A second row for an already-configured contact violates
 * `obligation_contact_commissions_workspace_contact_uidx`; the caller maps that to 409.
 */
export async function upsertObligationContactCommissions(
  tenant: string,
  records: readonly ObligationContactCommission[],
): Promise<void> {
  if (records.length === 0) return;
  const subdomain = tenant.trim().toLowerCase();
  await withTenant(subdomain, async (tx) => {
    await tx
      .insert(obligationContactCommissions)
      .values(
        records.map((record) => ({
          id: record.id.trim(),
          workspaceSubdomain: subdomain,
          contactId: record.contact_id.trim(),
          percentage: String(record.percentage),
          accountId: record.account_id.trim(),
        })),
      )
      .onConflictDoUpdate({
        target: [obligationContactCommissions.workspaceSubdomain, obligationContactCommissions.id],
        set: {
          contactId: sql`excluded.contact_id`,
          percentage: sql`excluded.percentage`,
          accountId: sql`excluded.account_id`,
          updatedAt: sql`now()`,
        },
      });
  });
}

/** Removes one commission row; `false` when no such row exists in the workspace. */
export async function deleteObligationContactCommission(
  tenant: string,
  id: string,
): Promise<boolean> {
  const subdomain = tenant.trim().toLowerCase();
  return withTenant(subdomain, async (tx) => {
    const deleted = await tx
      .delete(obligationContactCommissions)
      .where(
        and(
          eq(obligationContactCommissions.workspaceSubdomain, subdomain),
          eq(obligationContactCommissions.id, id.trim()),
        ),
      )
      .returning({ id: obligationContactCommissions.id });
    return deleted.length > 0;
  });
}
