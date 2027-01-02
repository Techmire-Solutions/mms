/**
 * @file obligationPostingLogic.ts
 * @description Pure ledger line builder for Obligation Collections based on Wakala distributions.
 */

import { isJournalEntryBalanced, moneyToCents } from "./accountingLedgerInvariants.js";
import {
  allocateWakalaSplits,
  splitObligationWithCommissionCents,
} from "./obligationSplitAllocation.js";
import type { JournalLine } from "./accountingModuleManifest.js";

export interface ObligationDistributionRule {
  id: string;
  name: string;
  percentage: number;
  type: "Income" | "Liability";
  accountId?: string | null;
}

/**
 * Posting-relevant fields of an obligation collection.
 *
 * A change to any of these invalidates an existing journal entry, so they are
 * exactly the fields {@link buildObligationRevisionKey} hashes.
 */
export interface ObligationPostingRevisionSource {
  amount: number;
  payment_mode: string;
  debit_account_id?: string | null;
  received_date?: string;
  obligation_type_id: string;
  mujtahid_representative_id: string;
  commission_applied?: boolean | null;
  commission_percentage?: number | null;
  commission_account_id?: string | null;
}

/**
 * Stable key identifying one posted revision of an obligation collection.
 *
 * Editing a collection must reverse the stale journal entry and post a fresh
 * one. Entries are filed under `(source_type, source_id)` and that key is
 * unique, so every revision needs its own `source_id`. Distribution rules are
 * deliberately excluded: re-splitting past receipts when a wakala percentage
 * changes would rewrite closed periods.
 */
export function buildObligationRevisionKey(source: ObligationPostingRevisionSource): string {
  return [
    moneyToCents(source.amount),
    (source.payment_mode || "").trim().toLowerCase(),
    (source.debit_account_id || "").trim(),
    source.received_date || "",
    source.obligation_type_id,
    source.mujtahid_representative_id,
    // Appended only when applied, so receipts that predate commission keep their old key and an
    // unrelated edit never reposts them.
    ...(source.commission_applied
      ? [
          `commission:${source.commission_percentage ?? 0}`,
          (source.commission_account_id || "").trim(),
        ]
      : []),
  ].join("|");
}

export interface ObligationPostingInput {
  collectionId: string;
  receiptNo: string;
  amount: number;
  date: string;
  paymentMode: string;
  description: string;
  distributions: ObligationDistributionRule[];
  debitAccountId?: string | null;
  cashAccountId?: string | null;
  bankAccountId?: string | null;
  defaultIncomeAccountId?: string | null;
  defaultLiabilityAccountId?: string | null;
  /**
   * The reference contact's commission, when the user applied it: credited first, and only the
   * remainder is split across `distributions`. `null`/omitted means zero commission.
   */
  commission?: { percentage: number; accountId: string } | null;
  /** Ids of the workspace chart of accounts. Lines referencing anything else are rejected. */
  knownAccountIds: ReadonlySet<string>;
}

const NON_CASH_ASSET_RE = /receiv|prepaid|accumulated|contra|deposit|advance/i;

function isAssetLiquidAccount(account: {
  type: string;
  code: string;
  name: string;
  subtype?: string | null;
}): boolean {
  if (account.type !== "Asset") return false;
  const haystack = `${account.name} ${account.subtype ?? ""}`.toLowerCase();
  if (NON_CASH_ASSET_RE.test(haystack)) return false;
  return account.code.startsWith("10") || haystack.includes("cash") || haystack.includes("bank");
}

/** True when an Asset account represents a bank account (for Online/Bank obligation receipts). */
export function isObligationBankAccount(account: {
  type: string;
  code: string;
  name: string;
  subtype?: string | null;
}): boolean {
  if (!isAssetLiquidAccount(account)) return false;
  const name = account.name.toLowerCase();
  const subtype = (account.subtype ?? "").toLowerCase();
  return name.includes("bank") || subtype === "bank" || account.code === "10300";
}

/** True when an Asset account represents a cash/petty-cash account (for Cash obligation receipts). */
export function isObligationCashAccount(account: {
  type: string;
  code: string;
  name: string;
  subtype?: string | null;
}): boolean {
  return isAssetLiquidAccount(account) && !isObligationBankAccount(account);
}

/** True when the chosen debit account is valid for the collection's payment mode. */
export function isDebitAccountValidForPaymentMode(
  account: { type: string; code: string; name: string; subtype?: string | null },
  paymentMode: string,
): boolean {
  const mode = (paymentMode || "").trim().toLowerCase();
  if (mode === "cash") return isObligationCashAccount(account);
  return isObligationBankAccount(account);
}

/** Resolves the receiving asset account strictly without cross-mode fallback. */
export function resolveObligationAssetAccount(
  paymentMode: string,
  accounts: { cashAccountId?: string | null; bankAccountId?: string | null },
): string | null {
  const mode = (paymentMode || "").trim().toLowerCase();
  if (mode === "cash") return accounts.cashAccountId || null;
  return accounts.bankAccountId || null;
}

/** Builds balanced Dr (selected debitAccountId) / Cr Distributions journal lines. */
export function buildObligationPostingLines(input: ObligationPostingInput): JournalLine[] | null {
  const { collectionId, amount, paymentMode, distributions, debitAccountId, knownAccountIds } =
    input;

  if (amount <= 0 || !Number.isFinite(amount)) return null;

  const assetAccountId = (debitAccountId ?? "").trim();
  if (!assetAccountId || !knownAccountIds.has(assetAccountId)) return null;

  const totalCents = moneyToCents(amount);
  if (totalCents <= 0) return null;

  if (distributions.length === 0) return null;

  const lines: JournalLine[] = [];

  // Debit: Explicitly selected Cash or Bank account
  lines.push({
    id: `oc-dr-${collectionId}`,
    account_id: assetAccountId,
    debit: amount,
    credit: 0,
    description: `Received via ${paymentMode || "Cash"}`,
  });

  // One allocation rule, shared with the frontend summary (obligationSplitAllocation).
  const distCentsList: {
    rule: ObligationDistributionRule;
    cents: number;
    targetAccountId: string;
  }[] = [];

  for (const dist of distributions) {
    const targetAccountId = (dist.accountId ?? "").trim();

    // Every distribution must explicitly map to a known account in the chart; never assume a default.
    if (!targetAccountId || !knownAccountIds.has(targetAccountId)) return null;

    distCentsList.push({ rule: dist, cents: 0, targetAccountId });
  }

  const commissionAccountId = (input.commission?.accountId ?? "").trim();
  const hasCommission = Boolean(input.commission && input.commission.percentage > 0);
  if (hasCommission && (!commissionAccountId || !knownAccountIds.has(commissionAccountId))) {
    return null;
  }

  if (hasCommission) {
    // 1. Liability first (untouched) → 2. Commission from Income only → 3. Remaining Income.
    const split = splitObligationWithCommissionCents(
      totalCents,
      distributions,
      input.commission?.percentage,
    );
    if (!split) return null;

    for (let i = 0; i < distCentsList.length; i += 1) {
      const item = distCentsList[i]!;
      if (item.rule.type !== "Liability") continue;
      const lineAmount = (split.liabilityCentsByIndex[i] ?? 0) / 100;
      if (lineAmount <= 0) continue;
      lines.push({
        id: `oc-cr-${collectionId}-${item.rule.id || i}`,
        account_id: item.targetAccountId,
        debit: 0,
        credit: lineAmount,
        description: `${item.rule.name} (${item.rule.percentage}%)`,
      });
    }

    if (split.commissionCents > 0) {
      lines.push({
        id: `oc-cm-${collectionId}`,
        account_id: commissionAccountId,
        debit: 0,
        credit: split.commissionCents / 100,
        description: `Commission (${input.commission?.percentage}%)`,
      });
    }

    for (let i = 0; i < distCentsList.length; i += 1) {
      const item = distCentsList[i]!;
      if (item.rule.type !== "Income") continue;
      const lineAmount = (split.incomeCentsByIndex[i] ?? 0) / 100;
      if (lineAmount <= 0) continue;
      lines.push({
        id: `oc-cr-${collectionId}-${item.rule.id || i}`,
        account_id: item.targetAccountId,
        debit: 0,
        credit: lineAmount,
        description: `${item.rule.name} (${item.rule.percentage}%)`,
      });
    }

    return isJournalEntryBalanced(lines) ? lines : null;
  }

  const allocatedCents = allocateWakalaSplits(
    totalCents,
    distributions.map((dist) => dist.percentage),
  );
  for (let i = 0; i < distCentsList.length; i += 1) {
    distCentsList[i]!.cents = allocatedCents[i] ?? 0;
  }

  for (let i = 0; i < distCentsList.length; i++) {
    const item = distCentsList[i];
    const lineAmount = item.cents / 100;
    if (lineAmount <= 0) continue;

    lines.push({
      id: `oc-cr-${collectionId}-${item.rule.id || i}`,
      account_id: item.targetAccountId,
      debit: 0,
      credit: lineAmount,
      description: `${item.rule.name} (${item.rule.percentage}%)`,
    });
  }

  return isJournalEntryBalanced(lines) ? lines : null;
}
