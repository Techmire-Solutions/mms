import { sql } from "drizzle-orm";
import { planContactPhoneCleanup, type StoredContactPhoneRow } from "@mms/contracts";
import { loadBackendEnv } from "../config/loadEnv.js";
import { closeDatabase, initializeDatabaseConnection } from "@mms/db/client";
import { withGlobalTenant } from "@mms/db/context";
import { logger } from "../lib/logger.js";

loadBackendEnv();

/**
 * One-off repair for contacts whose stored phones were doubled before merge/save
 * started deduplicating them (`0300…` + `+92 300…`, `+91`/`+92` copies, doubled digit
 * strings). The directory already hides the copies on read; this removes them from
 * `contact_phones` with the same `dedupeContactPhones` rules.
 *
 *   pnpm --filter mms-api cleanup:contact-phones                    # dry run: report only
 *   pnpm --filter mms-api cleanup:contact-phones --apply            # delete the copies
 *   ... --tenant=<subdomain> --country-code=+92                     # optional filters
 *
 * Dry run by default; `DRY_RUN=1` forces a dry run even with `--apply`. With `--apply`
 * each contact is repaired in its own transaction: its phone rows are locked and
 * re-read, the plan is recomputed, and only then are copies deleted. A contact whose
 * repair fails (e.g. the kept number now collides with another contact) is rolled
 * back and reported; the rest continue.
 */

// A type literal (not an interface) so it satisfies `execute<Record<string, unknown>>`.
type PhoneRow = {
  [K in keyof StoredContactPhoneRow]: StoredContactPhoneRow[K];
} & {
  workspace_subdomain: string;
  contact_id: string;
};

interface CliOptions {
  apply: boolean;
  tenant: string;
  countryCode: string;
}

function readOptions(argv: readonly string[]): CliOptions {
  const value = (name: string): string =>
    argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? "";
  const dryRunForced = /^(1|true|yes)$/i.test(process.env.DRY_RUN ?? "");
  return {
    apply: argv.includes("--apply") && !dryRunForced,
    tenant: value("tenant").trim(),
    countryCode: value("country-code").trim() || "+92",
  };
}

const PHONE_COLUMNS = sql`workspace_subdomain, contact_id, id, label, number,
  country_code AS "countryCode", is_primary AS "isPrimary", whatsapp_status AS "whatsappStatus"`;

async function loadCandidateRows(tenant: string): Promise<PhoneRow[]> {
  const tenantFilter = tenant ? sql`AND workspace_subdomain = ${tenant}` : sql``;
  return withGlobalTenant(async (tx) => {
    const result = await tx.execute<PhoneRow>(sql`
      SELECT ${PHONE_COLUMNS} FROM contact_phones
       WHERE (workspace_subdomain, contact_id) IN (
         SELECT workspace_subdomain, contact_id FROM contact_phones
          WHERE true ${tenantFilter}
          GROUP BY workspace_subdomain, contact_id HAVING count(*) > 1)
       ORDER BY workspace_subdomain, contact_id, sort_order, created_at, id`);
    return result.rows;
  });
}

function groupByContact(rows: readonly PhoneRow[]): Map<string, PhoneRow[]> {
  const groups = new Map<string, PhoneRow[]>();
  for (const row of rows) {
    const key = `${row.workspace_subdomain}\u0000${row.contact_id}`;
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/** Locks, re-reads and repairs one contact; returns the number of rows deleted. */
async function repairContact(
  workspace: string,
  contactId: string,
  countryCode: string,
): Promise<number> {
  return withGlobalTenant(async (tx) => {
    const locked = await tx.execute<PhoneRow>(sql`
      SELECT ${PHONE_COLUMNS} FROM contact_phones
       WHERE workspace_subdomain = ${workspace} AND contact_id = ${contactId}
       ORDER BY sort_order, created_at, id
       FOR UPDATE`);
    const plan = planContactPhoneCleanup(locked.rows, countryCode);
    if (plan.deleteIds.length === 0) return 0;
    await tx.execute(sql`
      DELETE FROM contact_phones
       WHERE workspace_subdomain = ${workspace} AND contact_id = ${contactId}
         AND id IN (${sql.join(
           plan.deleteIds.map((id) => sql`${id}`),
           sql`, `,
         )})`);
    for (const update of plan.updates) {
      await tx.execute(sql`
        UPDATE contact_phones
           SET number = ${update.number}, country_code = ${update.countryCode},
               is_primary = ${update.isPrimary}, whatsapp_status = ${update.whatsappStatus}
         WHERE workspace_subdomain = ${workspace} AND contact_id = ${contactId}
           AND id = ${update.id}`);
    }
    return plan.deleteIds.length;
  });
}

async function main(): Promise<void> {
  const options = readOptions(process.argv.slice(2));
  initializeDatabaseConnection();
  const groups = groupByContact(await loadCandidateRows(options.tenant));

  const perWorkspace = new Map<string, { contacts: number; rows: number }>();
  const affected: Array<{ workspace: string; contactId: string; rows: number }> = [];
  for (const rows of groups.values()) {
    const first = rows[0];
    if (!first) continue;
    const plan = planContactPhoneCleanup(rows, options.countryCode);
    if (plan.deleteIds.length === 0) continue;
    affected.push({
      workspace: first.workspace_subdomain,
      contactId: first.contact_id,
      rows: plan.deleteIds.length,
    });
    const tally = perWorkspace.get(first.workspace_subdomain) ?? { contacts: 0, rows: 0 };
    tally.contacts += 1;
    tally.rows += plan.deleteIds.length;
    perWorkspace.set(first.workspace_subdomain, tally);
  }

  // Public audit logs (ops-audit.yml) must not name customer workspaces.
  const redact = /^(1|true|yes)$/i.test(process.env.AUDIT_REDACT_SAMPLES ?? "");
  let workspaceIndex = 0;
  for (const [workspace, tally] of perWorkspace) {
    workspaceIndex += 1;
    const label = redact ? `workspace #${workspaceIndex}` : workspace;
    console.log(
      `[cleanup:contact-phones] ${label}: ${tally.contacts} contact(s), ${tally.rows} duplicate phone row(s)`,
    );
  }
  if (!options.apply) {
    console.log(
      `[cleanup:contact-phones] dry run: ${affected.length} contact(s) would be repaired. Re-run with --apply to delete the copies.`,
    );
    await closeDatabase();
    return;
  }

  let deleted = 0;
  let failed = 0;
  for (const item of affected) {
    try {
      deleted += await repairContact(item.workspace, item.contactId, options.countryCode);
    } catch (error: unknown) {
      failed += 1;
      logger.warn(
        { err: error, workspace: item.workspace, contactId: item.contactId },
        "[cleanup:contact-phones] contact skipped",
      );
    }
  }
  console.log(
    `[cleanup:contact-phones] deleted ${deleted} duplicate phone row(s); ${failed} contact(s) skipped.`,
  );
  await closeDatabase();
}

main().catch(async (error: unknown) => {
  logger.error({ err: error }, "cleanup:contact-phones failed");
  process.exitCode = 1;
  await closeDatabase();
});
