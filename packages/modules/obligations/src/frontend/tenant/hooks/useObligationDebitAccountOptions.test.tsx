import { describe, expect, it, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ObligationEligibleDebitAccounts } from "@mms/contracts";
import { useObligationDebitAccountOptions } from "./useObligationDebitAccountOptions";

const state: { eligible: ObligationEligibleDebitAccounts } = { eligible: { Cash: [], Online: [] } };

vi.mock("../host/accountingCollection", () => ({
  useAccountingContractAccounts: () => ({
    isLoading: false,
    data: {
      status: 200,
      body: {
        accounts: [
          { id: "petty", code: "10200", name: "Petty Cash", type: "Asset", isActive: true },
          { id: "cash", code: "10100", name: "Cash in Hand", type: "Asset", isActive: true },
          { id: "old", code: "10150", name: "Old Till", type: "Asset", isActive: false },
          { id: "bank", code: "10300", name: "Meezan Bank", type: "Asset", subtype: "bank" },
          { id: "hbl", code: "10310", name: "HBL Bank", type: "Asset", subtype: "bank" },
        ],
      },
    },
  }),
}));

vi.mock("./useObligationsSetupConfig", () => ({
  useComposedObligationsSettings: () => ({ eligibleDebitAccountIds: state.eligible }),
}));

function values(mode: string, retain?: string | null): string[] {
  let result: string[] = [];
  function Probe(): React.JSX.Element | null {
    result = useObligationDebitAccountOptions(mode, retain).options.map((option) => option.value);
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return result;
}

describe("useObligationDebitAccountOptions", () => {
  beforeEach(() => {
    state.eligible = { Cash: [], Online: [] };
  });

  it("offers every active account of the mode's type when Setup selects none", () => {
    expect(values("Cash")).toEqual(["cash", "petty"]);
    expect(values("Online")).toEqual(["bank", "hbl"]);
  });

  it("offers only the accounts Setup selected for the payment mode", () => {
    state.eligible = { Cash: ["cash"], Online: ["hbl"] };
    expect(values("Cash")).toEqual(["cash"]);
    expect(values("Online")).toEqual(["hbl"]);
  });

  it("keeps an edited receipt's current account listed", () => {
    state.eligible = { Cash: ["cash"], Online: [] };
    expect(values("Cash", "petty")).toEqual(["cash", "petty"]);
  });
});
