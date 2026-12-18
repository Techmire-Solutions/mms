import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ObligationsDebitAccountsSection } from "./ObligationsDebitAccountsSection";

vi.mock("../../hooks/useObligationDebitAccountsSetup", () => ({
  useObligationDebitAccountsSetup: () => ({
    draft: { Cash: ["cash"], Online: [] },
    choices: {
      Cash: [
        { id: "cash", label: "10100 - Cash in Hand" },
        { id: "petty", label: "10200 - Petty Cash" },
      ],
      Online: [{ id: "bank", label: "10300 - Meezan Bank" }],
    },
    toggle: vi.fn(),
    save: vi.fn(),
    saving: false,
    isDirty: false,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

describe("ObligationsDebitAccountsSection", () => {
  it("lists Cash and Bank accounts with the Setup selection checked", () => {
    const html = renderToStaticMarkup(<ObligationsDebitAccountsSection />);

    expect(html).toContain("obligations.debitAccounts.title");
    expect(html).toContain("obligations.debitAccounts.cashTitle");
    expect(html).toContain("obligations.debitAccounts.bankTitle");
    expect(html).toContain("10200 - Petty Cash");
    expect(html).toContain("10300 - Meezan Bank");
    // Cash has a selection; Online has none, so it explains that every bank account is offered.
    expect(html).toContain("common.selectedCount");
    expect(html).toContain("obligations.debitAccounts.allowAllHint");
    expect(html.match(/aria-checked="true"/g)?.length ?? 0).toBe(1);
    expect(html).toContain("common.save");
  });
});
