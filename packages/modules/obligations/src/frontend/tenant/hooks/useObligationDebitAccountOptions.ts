import { useMemo } from "react";
import { isDebitAccountValidForPaymentMode, type Account } from "@mms/contracts";
import { useAccountingContractAccounts } from "../host/accountingCollection";

export interface DebitAccountOption {
  value: string;
  label: string;
}

/**
 * Chart-of-accounts options for the debit (receiving) account on an obligation collection.
 * Filters strictly to Cash accounts when payment mode is Cash, or Bank accounts when Online.
 */
export function useObligationDebitAccountOptions(paymentMode: string): {
  options: DebitAccountOption[];
  isLoading: boolean;
} {
  const accountsQuery = useAccountingContractAccounts({});
  const body = accountsQuery.data?.status === 200 ? accountsQuery.data.body : undefined;
  const accounts: Account[] | undefined = body?.accounts;

  const options = useMemo(() => {
    if (!accounts?.length) return [];
    return accounts
      .filter(
        (account) =>
          account.isActive !== false && isDebitAccountValidForPaymentMode(account, paymentMode),
      )
      .toSorted((left, right) => left.code.localeCompare(right.code))
      .map((account) => ({
        value: account.id,
        label: `${account.code} - ${account.name}`,
      }));
  }, [accounts, paymentMode]);

  return { options, isLoading: Boolean(accountsQuery.isLoading) };
}
