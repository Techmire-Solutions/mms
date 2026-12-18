import { describe, expect, it } from "vitest";
import {
  buildObligationPostingLines,
  buildObligationRevisionKey,
  type ObligationPostingInput,
} from "./obligationPostingLogic.js";

const KNOWN_ACCOUNTS = new Set(["acc-cash", "acc-imam", "acc-sadat", "acc-commission"]);

const baseInput: ObligationPostingInput = {
  collectionId: "oc-1",
  receiptNo: "REC-1",
  amount: 1000,
  date: "2026-12-18",
  paymentMode: "Cash",
  description: "Khums receipt",
  debitAccountId: "acc-cash",
  knownAccountIds: KNOWN_ACCOUNTS,
  distributions: [
    { id: "d1", name: "Sahm Imam", percentage: 50, type: "Income", accountId: "acc-imam" },
    { id: "d2", name: "Sahm Sadat", percentage: 50, type: "Liability", accountId: "acc-sadat" },
  ],
};

const credits = (lines: ReturnType<typeof buildObligationPostingLines>) =>
  (lines ?? []).filter((line) => line.credit > 0).map((line) => [line.account_id, line.credit]);

describe("buildObligationPostingLines with contact commission", () => {
  it("given an applied 10% commission, should credit the commission account and split the remaining 90% per the wakala", () => {
    // Arrange
    const input: ObligationPostingInput = {
      ...baseInput,
      commission: { percentage: 10, accountId: "acc-commission" },
    };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    expect(lines?.[0]).toMatchObject({ account_id: "acc-cash", debit: 1000, credit: 0 });
    expect(credits(lines)).toEqual([
      ["acc-commission", 100],
      ["acc-imam", 450],
      ["acc-sadat", 450],
    ]);
    expect(lines?.[1]?.description).toBe("Commission (10%)");
  });

  it("given no commission, should distribute 100% of the receipt per the wakala", () => {
    // Arrange
    const input: ObligationPostingInput = { ...baseInput, commission: null };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    expect(credits(lines)).toEqual([
      ["acc-imam", 500],
      ["acc-sadat", 500],
    ]);
  });

  it("given an uneven commission, should still post a balanced entry to the cent", () => {
    // Arrange
    const input: ObligationPostingInput = {
      ...baseInput,
      amount: 10.01,
      commission: { percentage: 3.33, accountId: "acc-commission" },
    };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    const totalCredit = (lines ?? []).reduce((sum, line) => sum + Math.round(line.credit * 100), 0);
    expect(totalCredit).toBe(1001);
    expect(credits(lines)[0]).toEqual(["acc-commission", 0.33]);
  });

  it("given a commission account outside the chart, should refuse to post", () => {
    // Arrange
    const input: ObligationPostingInput = {
      ...baseInput,
      commission: { percentage: 10, accountId: "acc-unknown" },
    };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    expect(lines).toBeNull();
  });

  it("given a 100% commission, should credit only the commission account", () => {
    // Arrange
    const input: ObligationPostingInput = {
      ...baseInput,
      commission: { percentage: 100, accountId: "acc-commission" },
    };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    expect(credits(lines)).toEqual([["acc-commission", 1000]]);
  });
});

describe("buildObligationRevisionKey with commission", () => {
  const source = {
    amount: 1000,
    payment_mode: "Cash",
    received_date: "2026-12-18",
    obligation_type_id: "ot-1",
    mujtahid_representative_id: "rep-1",
  };

  it("given commission not applied, should keep the pre-commission key so existing receipts are not reposted", () => {
    // Arrange
    const explicitOff = { ...source, commission_applied: false, commission_percentage: null };

    // Act
    const key = buildObligationRevisionKey(explicitOff);

    // Assert
    expect(key).toBe(buildObligationRevisionKey(source));
  });

  it("given commission toggled on or its snapshot changed, should return a different key", () => {
    // Arrange
    const applied = {
      ...source,
      commission_applied: true,
      commission_percentage: 10,
      commission_account_id: "acc-commission",
    };

    // Act
    const appliedKey = buildObligationRevisionKey(applied);

    // Assert
    expect(appliedKey).not.toBe(buildObligationRevisionKey(source));
    expect(buildObligationRevisionKey({ ...applied, commission_percentage: 12 })).not.toBe(
      appliedKey,
    );
    expect(buildObligationRevisionKey({ ...applied, commission_account_id: "acc-2" })).not.toBe(
      appliedKey,
    );
  });
});
