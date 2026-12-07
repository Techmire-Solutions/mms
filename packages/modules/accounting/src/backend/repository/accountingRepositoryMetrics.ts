import { and, eq, isNull, sql } from "drizzle-orm";
import {
  MODULE_METRICS_DEFAULT_PERIOD_DAYS,
  moneyToCents,
  roundMoneyAmount,
  type AccountingCommandMetricsSnapshot,
} from "@mms/contracts";
import { accountingAccounts, accountingEntries, accountingJournalLines } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";
import { workspaceTodayIso } from "./workspaceDay.js";

/** Shift a YYYY-MM-DD calendar day by a signed number of days (DST-safe). */
export function shiftCalendarDay(isoDay: string, deltaDays: number): string {
  const [year, month, day] = isoDay.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + deltaDays)).toISOString().slice(0, 10);
}

/**
 * SQL aggregates for Accounting command-centre metrics. Sign conventions
 * mirror the prior JS reducer (`computeAccountingCommandMetrics`):
 *   assets     = sum(debit - credit)  for type = 'Asset'
 *   liabilities= sum(credit - debit)   for type = 'Liability'
 *   revenue    = sum(credit - debit)   for type = 'Revenue'
 *   expenses   = sum(debit - credit)   for type = 'Expense'
 *   surplus    = revenue - expenses
 * `postedVolume` sums `debit` over every line of posted active entries
 * (regardless of whether the line's account exists), so it is computed via a
 * LEFT JOIN to accounts while balances use CASE on account type (missing or
 * soft-deleted accounts contribute 0, matching the JS `accountById.get` skip).
 */
export async function aggregateAccountingCommandMetrics(
  tenant: string,
  periodDays: number = MODULE_METRICS_DEFAULT_PERIOD_DAYS,
): Promise<AccountingCommandMetricsSnapshot> {
  const subdomain = tenant.trim().toLowerCase();
  const safePeriodDays =
    Number.isFinite(periodDays) && periodDays > 0 ? periodDays : MODULE_METRICS_DEFAULT_PERIOD_DAYS;
  // Workspace-local calendar window: `accountingEntries.date` is a YYYY-MM-DD `date`
  // column, so the boundary must derive from the workspace's day, not the server's UTC
  // clock (a UTC `toISOString().slice(0,10)` lands on the wrong day for a workspace
  // ahead of/behind UTC). Calendar-day arithmetic (not a fixed +24h step) also keeps
  // the boundary correct across DST transitions.
  const periodStart = shiftCalendarDay(await workspaceTodayIso(subdomain), -safePeriodDays);
  // First day of the oldest of the six charted months. Bounding the series by
  // date lets the `(workspace, status, date)` index serve it; `LIMIT 6` alone
  // still scanned and hash-aggregated the tenant's entire posted journal.
  const monthlyStart = (() => {
    const [year, month] = periodStart.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1 - 5, 1)).toISOString().slice(0, 10);
  })();

  return withTenantRead(subdomain, async (tx) => {
    const activeEntries = and(
      eq(accountingEntries.workspaceSubdomain, subdomain),
      isNull(accountingEntries.deletedAt),
    );

    const [entryRow] = await tx
      .select({
        totalEntries: sql<number>`count(*)::int`,
        posted: sql<number>`count(*) filter (where ${accountingEntries.status} = 'posted')::int`,
        draft: sql<number>`count(*) filter (where ${accountingEntries.status} = 'draft')::int`,
        newThisPeriod: sql<number>`count(*) filter (where ${accountingEntries.date} >= ${periodStart})::int`,
      })
      .from(accountingEntries)
      .where(activeEntries);

    const activeAccounts = and(
      eq(accountingAccounts.workspaceSubdomain, subdomain),
      isNull(accountingAccounts.deletedAt),
    );
    const [accountRow] = await tx
      .select({
        activeAccounts: sql<number>`count(*) filter (where ${accountingAccounts.isActive} = true)::int`,
        inactiveAccounts: sql<number>`count(*) filter (where ${accountingAccounts.isActive} = false)::int`,
      })
      .from(accountingAccounts)
      .where(activeAccounts);

    // Lines of posted active entries, LEFT JOINed to active accounts. Missing /
    // soft-deleted accounts contribute 0 to balances (acc.type is null) but
    // their lines still count toward postedVolume.
    //
    // The sums stay `numeric` and cross the boundary as exact decimal text, converted
    // once through `roundMoneyAmount`. The previous `::float8` shape ran the aggregate
    // through a lossy double before `Number(...)`: the dashboard's money then depended
    // on IEEE rounding rather than on the column type, and `surplus` was a float
    // subtraction instead of the exact difference. This is the same boundary rule
    // `accountingRepositoryReport` already follows for the trial balance.
    const [balanceRow] = await tx
      .select({
        postedVolume: sql<string>`coalesce(sum(${accountingJournalLines.debit}), 0)::numeric::text`,
        assets: sql<string>`coalesce(sum(case when ${accountingAccounts.type} = 'Asset' then ${accountingJournalLines.debit} - ${accountingJournalLines.credit} else 0 end), 0)::numeric::text`,
        liabilities: sql<string>`coalesce(sum(case when ${accountingAccounts.type} = 'Liability' then ${accountingJournalLines.credit} - ${accountingJournalLines.debit} else 0 end), 0)::numeric::text`,
        revenue: sql<string>`coalesce(sum(case when ${accountingAccounts.type} = 'Revenue' then ${accountingJournalLines.credit} - ${accountingJournalLines.debit} else 0 end), 0)::numeric::text`,
        expenses: sql<string>`coalesce(sum(case when ${accountingAccounts.type} = 'Expense' then ${accountingJournalLines.debit} - ${accountingJournalLines.credit} else 0 end), 0)::numeric::text`,
      })
      .from(accountingJournalLines)
      .innerJoin(
        accountingEntries,
        and(
          eq(accountingJournalLines.workspaceSubdomain, accountingEntries.workspaceSubdomain),
          eq(accountingJournalLines.entryId, accountingEntries.id),
          isNull(accountingEntries.deletedAt),
          eq(accountingEntries.status, "posted"),
        ),
      )
      .leftJoin(
        accountingAccounts,
        and(
          eq(accountingJournalLines.workspaceSubdomain, accountingAccounts.workspaceSubdomain),
          eq(accountingJournalLines.accountId, accountingAccounts.id),
          isNull(accountingAccounts.deletedAt),
        ),
      )
      .where(eq(accountingJournalLines.workspaceSubdomain, subdomain));

    /**
     * Six-month revenue/expense series for the dashboard chart. Same filters as
     * the balance aggregate (posted, non-deleted, active accounts) so a month's
     * figures reconcile with the totals above.
     */
    const monthlyRows = await tx
      .select({
        month: sql<string>`to_char(${accountingEntries.date}, 'YYYY-MM')`,
        revenue: sql<string>`coalesce(sum(case when ${accountingAccounts.type} = 'Revenue' then ${accountingJournalLines.credit} - ${accountingJournalLines.debit} else 0 end), 0)::numeric::text`,
        expenses: sql<string>`coalesce(sum(case when ${accountingAccounts.type} = 'Expense' then ${accountingJournalLines.debit} - ${accountingJournalLines.credit} else 0 end), 0)::numeric::text`,
      })
      .from(accountingJournalLines)
      .innerJoin(
        accountingEntries,
        and(
          eq(accountingJournalLines.workspaceSubdomain, accountingEntries.workspaceSubdomain),
          eq(accountingJournalLines.entryId, accountingEntries.id),
          isNull(accountingEntries.deletedAt),
          eq(accountingEntries.status, "posted"),
        ),
      )
      .leftJoin(
        accountingAccounts,
        and(
          eq(accountingJournalLines.workspaceSubdomain, accountingAccounts.workspaceSubdomain),
          eq(accountingJournalLines.accountId, accountingAccounts.id),
          isNull(accountingAccounts.deletedAt),
        ),
      )
      .where(
        and(
          eq(accountingJournalLines.workspaceSubdomain, subdomain),
          sql`${accountingEntries.date} >= ${monthlyStart}`,
        ),
      )
      .groupBy(sql`to_char(${accountingEntries.date}, 'YYYY-MM')`)
      .orderBy(sql`to_char(${accountingEntries.date}, 'YYYY-MM') desc`)
      .limit(6);

    const revenue = roundMoneyAmount(balanceRow?.revenue ?? "0");
    const expenses = roundMoneyAmount(balanceRow?.expenses ?? "0");

    return {
      totalEntries: Number(entryRow?.totalEntries ?? 0),
      posted: Number(entryRow?.posted ?? 0),
      draft: Number(entryRow?.draft ?? 0),
      activeAccounts: Number(accountRow?.activeAccounts ?? 0),
      inactiveAccounts: Number(accountRow?.inactiveAccounts ?? 0),
      newThisPeriod: Number(entryRow?.newThisPeriod ?? 0),
      postedVolume: roundMoneyAmount(balanceRow?.postedVolume ?? "0"),
      revenue,
      expenses,
      // Exact difference in integer cents: the reported surplus must equal
      // revenue − expenses to the last cent, not to float precision.
      surplus: (moneyToCents(revenue) - moneyToCents(expenses)) / 100,
      assets: roundMoneyAmount(balanceRow?.assets ?? "0"),
      liabilities: roundMoneyAmount(balanceRow?.liabilities ?? "0"),
      // Oldest first for the chart's x-axis.
      monthly: [...monthlyRows].reverse().map((row) => ({
        month: row.month,
        revenue: roundMoneyAmount(row.revenue),
        expenses: roundMoneyAmount(row.expenses),
      })),
    };
  });
}
