import { useMemo } from "react";
import { filterEligibleObligationDebitAccounts, type Account } from "@mms/contracts";
import { useAccountingContractAccounts } from "../host/accountingCollection";
import { useComposedObligationsSettings } from "./useObligationsSetupConfig";

export interface DebitAccountOption {
  value: string;
  label: string;
}

/**
 * Chart-of-accounts options for the debit (receiving) account on an obligation collection.
 * Filters to Cash accounts when payment mode is Cash, or Bank accounts when Online, then to the
 * accounts selected for that mode in Obligations Setup (all of them when Setup selects none).
 * `retainAccountId` keeps an edited receipt's current account listed after Setup narrows the list.
 */
export function useObligationDebitAccountOptions(
  paymentMode: string,
  retainAccountId?: string | null,
): {
  options: DebitAccountOption[];
  isLoading: boolean;
} {
  const accountsQuery = useAccountingContractAccounts({});
  const { eligibleDebitAccountIds } = useComposedObligationsSettings();
  const body = accountsQuery?.data?.status === 200 ? accountsQuery.data.body : undefined;
  const accounts: Account[] | undefined = body?.accounts;

  const options = useMemo(() => {
    if (!accounts?.length || !eligibleDebitAccountIds) return [];
    const active = accounts.filter((account) => account.isActive !== false);
    return filterEligibleObligationDebitAccounts(active, paymentMode, eligibleDebitAccountIds, {
      retainAccountId,
    })
      .toSorted((left, right) => left.code.localeCompare(right.code))
      .map((account) => ({
        value: account.id,
        label: `${account.code} - ${account.name}`,
      }));
  }, [accounts, eligibleDebitAccountIds, paymentMode, retainAccountId]);

  return { options, isLoading: Boolean(accountsQuery?.isLoading) };
}
