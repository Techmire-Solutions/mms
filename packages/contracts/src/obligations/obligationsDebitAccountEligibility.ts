/**
 * @file obligationsDebitAccountEligibility.ts
 * @description Setup-configured debit (receiving) accounts for obligation receipts.
 *
 * Obligations Setup stores, per payment mode, the ledger accounts a receipt may debit. An empty list
 * for a mode means "not restricted": every account of that mode's type stays eligible, so
 * workspaces that never open the Setup screen keep the previous behaviour.
 */
import { z } from "zod";
import { isDebitAccountValidForPaymentMode } from "../finance/obligationPostingLogic.js";
import { OBLIGATION_PAYMENT_MODES, type ObligationPaymentMode } from "./obligationsEnums.js";

/** Eligible debit account ids keyed by payment mode (`Cash` → cash accounts, `Online` → bank). */
export type ObligationEligibleDebitAccounts = Record<ObligationPaymentMode, string[]>;

export const EMPTY_OBLIGATION_ELIGIBLE_DEBIT_ACCOUNTS: Readonly<ObligationEligibleDebitAccounts> = {
  Cash: [],
  Online: [],
};

const accountIdListSchema = z.array(z.string().trim().min(1).max(64)).max(500);

/** Write shape for `PUT /api/obligations/preferences`. */
export const obligationEligibleDebitAccountsSchema = z
  .object({ Cash: accountIdListSchema, Online: accountIdListSchema })
  .strict();

function normalizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  return [...new Set(ids)];
}

/** Coerces a stored preferences slice into the canonical shape; unknown keys are dropped. */
export function normalizeObligationEligibleDebitAccounts(
  raw: unknown,
): ObligationEligibleDebitAccounts {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { Cash: normalizeIdList(source.Cash), Online: normalizeIdList(source.Online) };
}

/** Maps a receipt payment mode to its eligibility list key (non-cash modes are bank receipts). */
export function obligationEligibilityModeKey(paymentMode: string): ObligationPaymentMode {
  return (paymentMode || "").trim().toLowerCase() === "cash"
    ? OBLIGATION_PAYMENT_MODES[0]
    : OBLIGATION_PAYMENT_MODES[1];
}

/** True when the account may be debited for the mode (always true when the mode is unrestricted). */
export function isDebitAccountEligibleForObligation(
  accountId: string,
  paymentMode: string,
  eligible: Readonly<ObligationEligibleDebitAccounts>,
): boolean {
  const list = eligible[obligationEligibilityModeKey(paymentMode)] ?? [];
  return list.length === 0 || list.includes(accountId.trim());
}

/**
 * Accounts offered as the debit account for a payment mode: matching type, then Setup eligibility.
 * `retainAccountId` keeps an existing receipt's current account visible after Setup narrows the list.
 */
export function filterEligibleObligationDebitAccounts<
  T extends { id: string; type: string; code: string; name: string; subtype?: string | null },
>(
  accounts: readonly T[],
  paymentMode: string,
  eligible: Readonly<ObligationEligibleDebitAccounts>,
  options: { retainAccountId?: string | null } = {},
): T[] {
  const retain = (options.retainAccountId ?? "").trim();
  return accounts.filter(
    (account) =>
      isDebitAccountValidForPaymentMode(account, paymentMode) &&
      (account.id === retain ||
        isDebitAccountEligibleForObligation(account.id, paymentMode, eligible)),
  );
}
