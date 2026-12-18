import { useCallback, useMemo, useState } from "react";
import {
  EMPTY_OBLIGATION_ELIGIBLE_DEBIT_ACCOUNTS,
  filterEligibleObligationDebitAccounts,
  normalizeObligationEligibleDebitAccounts,
  type Account,
  type ObligationEligibleDebitAccounts,
  type ObligationPaymentMode,
} from "@mms/contracts";
import { useAccountingContractAccounts } from "../host/accountingCollection";
import { useObligationsSettings } from "./useObligationsSettings";

export interface DebitAccountChoice {
  id: string;
  label: string;
}

/**
 * Draft state for Obligations → Setup → Debit Accounts: which Cash / Bank ledger accounts a receipt
 * may debit. Saving prunes ids that are no longer active accounts of the mode's type.
 */
export function useObligationDebitAccountsSetup() {
  const { settings, updateSettingsAsync, saving } = useObligationsSettings();
  const accountsQuery = useAccountingContractAccounts({});
  const accounts: Account[] = useMemo(() => {
    const body = accountsQuery?.data?.status === 200 ? accountsQuery.data.body : undefined;
    return (body?.accounts ?? []).filter((account: Account) => account.isActive !== false);
  }, [accountsQuery?.data]);

  const stored = useMemo(
    () => normalizeObligationEligibleDebitAccounts(settings.eligibleDebitAccountIds),
    [settings.eligibleDebitAccountIds],
  );
  const [draft, setDraft] = useState<ObligationEligibleDebitAccounts>(stored);
  const [previousStored, setPreviousStored] = useState(stored);
  const isDirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(stored), [draft, stored]);

  // Adopt an externally saved selection while the draft has no unsaved edits.
  if (previousStored !== stored) {
    setPreviousStored(stored);
    if (!isDirty) setDraft(stored);
  }

  const choices = useMemo(() => {
    const forMode = (mode: ObligationPaymentMode): DebitAccountChoice[] =>
      filterEligibleObligationDebitAccounts(
        accounts,
        mode,
        EMPTY_OBLIGATION_ELIGIBLE_DEBIT_ACCOUNTS,
      )
        .toSorted((left, right) => left.code.localeCompare(right.code))
        .map((account) => ({ id: account.id, label: `${account.code} - ${account.name}` }));
    return { Cash: forMode("Cash"), Online: forMode("Online") };
  }, [accounts]);

  const toggle = useCallback((mode: ObligationPaymentMode, accountId: string, checked: boolean) => {
    setDraft((prev) => {
      const without = prev[mode].filter((id) => id !== accountId);
      return { ...prev, [mode]: checked ? [...without, accountId] : without };
    });
  }, []);

  const save = useCallback(async () => {
    const known = (mode: ObligationPaymentMode) =>
      new Set(choices[mode].map((choice) => choice.id));
    const cash = known("Cash");
    const online = known("Online");
    const next: ObligationEligibleDebitAccounts = {
      Cash: draft.Cash.filter((id) => cash.has(id)),
      Online: draft.Online.filter((id) => online.has(id)),
    };
    await updateSettingsAsync({ ...settings, eligibleDebitAccountIds: next });
    setDraft(next);
  }, [choices, draft, settings, updateSettingsAsync]);

  return {
    draft,
    choices,
    toggle,
    save,
    saving,
    isDirty,
    isLoading: Boolean(accountsQuery?.isLoading),
    isError: Boolean(accountsQuery?.isError),
    refetch: () => void accountsQuery?.refetch?.(),
  };
}
