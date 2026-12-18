import type { ObligationsRepository } from "../repository/obligationsRepository.js";
import {
  isDebitAccountEligibleForObligation,
  normalizeObligationEligibleDebitAccounts,
  type ObligationCollection,
  type ObligationEligibleDebitAccounts,
} from "@mms/contracts";
import {
  assertReceiptDebitAccountEligible,
  assertReceiptDebitAccountValid,
  assertReceiptHasWakala,
  assertWakalaCompleteForReceipt,
} from "../domain/obligationWriteGuards.js";
import { ValidationError } from "@mms/be-core/http/errors";

/** Setup-selected debit accounts; unrestricted when the repository exposes no preferences. */
async function loadEligibleDebitAccounts(
  repo: ObligationsRepository,
  tenant: string,
): Promise<ObligationEligibleDebitAccounts> {
  const raw = typeof repo.getPreferences === "function" ? await repo.getPreferences(tenant) : null;
  return normalizeObligationEligibleDebitAccounts(raw?.eligibleDebitAccountIds);
}

/**
 * Debit accounts the stored receipts already use, for records whose account Setup no longer
 * allows. Only those ids are read, so the common (eligible) path costs no extra query.
 */
async function loadRetainedDebitAccounts(
  repo: ObligationsRepository,
  tenant: string,
  records: readonly ObligationCollection[],
  eligible: ObligationEligibleDebitAccounts,
): Promise<Map<string, string>> {
  const ids = records
    .filter(
      (record) =>
        record.id &&
        record.debit_account_id &&
        !isDebitAccountEligibleForObligation(
          record.debit_account_id,
          record.payment_mode,
          eligible,
        ),
    )
    .map((record) => record.id);
  if (ids.length === 0) return new Map();
  const previous = await repo.findObligationCollectionsByIds(tenant, ids, { deleted: "all" });
  return new Map(
    previous.flatMap((row) =>
      row.debit_account_id ? [[row.id, row.debit_account_id] as const] : [],
    ),
  );
}

/**
 * Rejects receipts whose type/representative pair has no complete wakala (100% split with
 * mapped ledger accounts), whose debit account is missing/mismatched for the payment mode, or
 * whose debit account Obligations Setup has not selected (unless the stored receipt already uses it).
 */
export async function guardReceipts(
  repo: ObligationsRepository,
  tenant: string,
  records: readonly ObligationCollection[],
): Promise<void> {
  if (records.length === 0) return;
  const [wakalas, distributions, ledgerAccounts] = await Promise.all([
    repo.listWakalaTypesByWorkspace(tenant),
    typeof repo.listObligationDistributionsByWorkspace === "function"
      ? repo.listObligationDistributionsByWorkspace(tenant)
      : Promise.resolve(null),
    typeof repo.listLedgerAccounts === "function"
      ? repo.listLedgerAccounts(tenant)
      : Promise.resolve(null),
  ]);
  const eligible = await loadEligibleDebitAccounts(repo, tenant);
  const retained = await loadRetainedDebitAccounts(repo, tenant, records, eligible);
  const knownAccountIds = ledgerAccounts
    ? new Set(ledgerAccounts.map((account) => account.id))
    : undefined;

  for (const record of records) {
    if (distributions) {
      assertWakalaCompleteForReceipt(
        {
          obligation_type_id: record.obligation_type_id,
          mujtahid_representative_id: record.mujtahid_representative_id,
        },
        wakalas,
        distributions,
        knownAccountIds,
      );
    } else {
      assertReceiptHasWakala(
        {
          obligation_type_id: record.obligation_type_id,
          mujtahid_representative_id: record.mujtahid_representative_id,
        },
        wakalas,
      );
    }

    if (ledgerAccounts) {
      assertReceiptDebitAccountValid(record.debit_account_id, record.payment_mode, ledgerAccounts);
    }
    assertReceiptDebitAccountEligible(
      record.debit_account_id,
      record.payment_mode,
      eligible,
      retained.get(record.id),
    );
  }
}

/**
 * Assigns server-authoritative receipt numbers to records with a blank `receipt_no`.
 *
 * The browser used to derive the next number from the list it happened to hold, so two
 * clients minted the same receipt number. The allocator claims a disjoint range under the
 * counter row lock (inside the caller's save transaction), so this is concurrency-safe.
 * A blank number with automatic numbering off is a validation error.
 */
export async function fillBlankReceiptNumbers(
  repo: ObligationsRepository,
  tenant: string,
  records: readonly ObligationCollection[],
): Promise<ObligationCollection[]> {
  const blankIndexes: number[] = [];
  for (let index = 0; index < records.length; index += 1) {
    if (!records[index]?.receipt_no?.trim()) blankIndexes.push(index);
  }
  if (blankIndexes.length === 0) return records.map((record) => ({ ...record }));

  const allocator = repo.allocateReceiptNumbers;
  if (!allocator) {
    throw new ValidationError(
      "Receipt number is required when automatic receipt numbering is disabled",
    );
  }

  const next = records.map((record) => ({ ...record }));

  // Group blank records by the calendar year of their `received_date` so a backdated
  // receipt continues that year's sequence instead of the server's year (each year is a
  // separate counter bucket under `annual_calendar` rollover). Records with a malformed
  // or missing date fall back to the server year.
  const byYear = new Map<string, number[]>();
  for (const index of blankIndexes) {
    const received = records[index]?.received_date;
    const year = received ? received.slice(0, 4) : "";
    const list = byYear.get(year);
    if (list) list.push(index);
    else byYear.set(year, [index]);
  }

  for (const [year, indexes] of byYear) {
    const date = year ? records[indexes[0]]?.received_date : undefined;
    const numbers = await allocator(tenant, { date, count: indexes.length });
    if (!numbers) {
      throw new ValidationError(
        "Receipt number is required when automatic receipt numbering is disabled",
      );
    }
    indexes.forEach((recordIndex, position) => {
      const number = numbers[position];
      if (!number) {
        throw new Error("Receipt number allocator returned fewer numbers than requested");
      }
      next[recordIndex] = { ...next[recordIndex], receipt_no: number };
    });
  }

  return next;
}
