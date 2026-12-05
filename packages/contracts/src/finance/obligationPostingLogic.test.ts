import { describe, expect, it } from "vitest";
import {
  buildObligationPostingLines,
  buildObligationRevisionKey,
  isDebitAccountValidForPaymentMode,
  isObligationBankAccount,
  isObligationCashAccount,
  resolveObligationAssetAccount,
  type ObligationPostingInput,
} from "./obligationPostingLogic.js";

const KNOWN_ACCOUNTS = new Set([
  "acc-cash",
  "acc-bank",
  "acc-inc",
  "acc-liab",
  "acc-sahm-imam",
  "acc-sahm-sadat",
  "acc-1",
  "acc-2",
  "acc-3",
]);

describe("obligationPostingLogic", () => {
  const baseInput: ObligationPostingInput = {
    collectionId: "oc-1",
    receiptNo: "REC-100",
    amount: 1000,
    date: "2026-10-24",
    paymentMode: "Cash",
    description: "Khums receipt",
    debitAccountId: "acc-cash",
    knownAccountIds: KNOWN_ACCOUNTS,
    distributions: [
      {
        id: "d1",
        name: "Sahm Imam",
        percentage: 50,
        type: "Income",
        accountId: "acc-sahm-imam",
      },
      {
        id: "d2",
        name: "Sahm Sadat",
        percentage: 50,
        type: "Liability",
        accountId: "acc-sahm-sadat",
      },
    ],
  };

  it("resolves asset accounts based on paymentMode", () => {
    expect(
      resolveObligationAssetAccount("Cash", {
        cashAccountId: "acc-cash",
        bankAccountId: "acc-bank",
      }),
    ).toBe("acc-cash");
    expect(
      resolveObligationAssetAccount("Bank", {
        cashAccountId: "acc-cash",
        bankAccountId: "acc-bank",
      }),
    ).toBe("acc-bank");
    expect(
      resolveObligationAssetAccount("Online", {
        cashAccountId: "acc-cash",
        bankAccountId: "acc-bank",
      }),
    ).toBe("acc-bank");
    expect(
      resolveObligationAssetAccount("Cheque", {
        cashAccountId: "acc-cash",
        bankAccountId: "acc-bank",
      }),
    ).toBe("acc-bank");
  });

  it("builds a balanced Dr Cash / Cr Distributions journal entry", () => {
    const lines = buildObligationPostingLines(baseInput);
    expect(lines).not.toBeNull();
    expect(lines).toHaveLength(3);

    // Dr Cash 1000
    expect(lines![0]).toEqual({
      id: "oc-dr-oc-1",
      account_id: "acc-cash",
      debit: 1000,
      credit: 0,
      description: "Received via Cash",
    });

    // Cr Sahm Imam 500
    expect(lines![1]).toEqual({
      id: "oc-cr-oc-1-d1",
      account_id: "acc-sahm-imam",
      debit: 0,
      credit: 500,
      description: "Sahm Imam (50%)",
    });

    // Cr Sahm Sadat 500
    expect(lines![2]).toEqual({
      id: "oc-cr-oc-1-d2",
      account_id: "acc-sahm-sadat",
      debit: 0,
      credit: 500,
      description: "Sahm Sadat (50%)",
    });

    const sumDr = lines!.reduce((acc, l) => acc + l.debit, 0);
    const sumCr = lines!.reduce((acc, l) => acc + l.credit, 0);
    expect(sumDr).toBe(sumCr);
  });

  it("refuses to assume default income/liability accounts when distributions have no explicit accountId", () => {
    const input: ObligationPostingInput = {
      ...baseInput,
      defaultIncomeAccountId: "acc-inc",
      defaultLiabilityAccountId: "acc-liab",
      distributions: [
        { id: "d1", name: "Madrassah", percentage: 40, type: "Income" },
        { id: "d2", name: "Marja", percentage: 60, type: "Liability" },
      ],
    };

    expect(buildObligationPostingLines(input)).toBeNull();
  });

  it("refuses to post when distributions list is empty", () => {
    expect(
      buildObligationPostingLines({
        ...baseInput,
        defaultIncomeAccountId: "acc-inc",
        distributions: [],
      }),
    ).toBeNull();
  });

  it("reconciles penny rounding differences on uneven splits", () => {
    const input: ObligationPostingInput = {
      ...baseInput,
      amount: 100,
      distributions: [
        { id: "d1", name: "Part A", percentage: 33.33, type: "Income", accountId: "acc-1" },
        { id: "d2", name: "Part B", percentage: 33.33, type: "Income", accountId: "acc-2" },
        { id: "d3", name: "Part C", percentage: 33.34, type: "Income", accountId: "acc-3" },
      ],
    };

    const lines = buildObligationPostingLines(input);
    expect(lines).not.toBeNull();
    expect(lines).toHaveLength(4);

    const sumDr = lines!.reduce((acc, l) => acc + l.debit, 0);
    const sumCr = lines!.reduce((acc, l) => acc + l.credit, 0);
    expect(sumDr).toBe(100);
    expect(sumCr).toBe(100);
  });

  it("given a sub-cent split across four equal rules, should still post a balanced entry", () => {
    // 4 x 25% of 0.02: rounding each line independently gave 4 cents of credits against a
    // 2-cent debit, and the residual pushed the largest line to -1 — which was then dropped,
    // unbalancing (and silently skipping) the entire posting. Largest-remainder allocation must
    // hand the two available cents to two lines and post nothing below zero.
    const input: ObligationPostingInput = {
      ...baseInput,
      amount: 0.02,
      distributions: [
        { id: "d1", name: "Q1", percentage: 25, type: "Income", accountId: "acc-1" },
        { id: "d2", name: "Q2", percentage: 25, type: "Income", accountId: "acc-2" },
        { id: "d3", name: "Q3", percentage: 25, type: "Income", accountId: "acc-3" },
        { id: "d4", name: "Q4", percentage: 25, type: "Income", accountId: "acc-liab" },
      ],
    };

    const lines = buildObligationPostingLines(input);
    expect(lines).not.toBeNull();
    expect(lines!.every((line) => line.credit >= 0 && line.debit >= 0)).toBe(true);
    const sumDr = lines!.reduce((acc, l) => acc + l.debit, 0);
    const sumCr = lines!.reduce((acc, l) => acc + l.credit, 0);
    expect(Math.round(sumDr * 100)).toBe(2);
    expect(Math.round(sumCr * 100)).toBe(2);
  });

  it("returns null if amount <= 0 or debitAccountId is missing", () => {
    expect(buildObligationPostingLines({ ...baseInput, amount: 0 })).toBeNull();
    expect(buildObligationPostingLines({ ...baseInput, debitAccountId: null })).toBeNull();
    expect(buildObligationPostingLines({ ...baseInput, debitAccountId: "" })).toBeNull();
  });

  it("given an account outside the chart of accounts, should refuse to post when building lines", () => {
    // Arrange
    const input: ObligationPostingInput = {
      ...baseInput,
      distributions: [
        { id: "d1", name: "Stale mapping", percentage: 100, type: "Income", accountId: "acc-gone" },
      ],
    };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    expect(lines).toBeNull();
  });

  it("given a debit account outside the chart, should refuse to post when building lines", () => {
    // Arrange
    const input: ObligationPostingInput = { ...baseInput, debitAccountId: "acc-removed" };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    expect(lines).toBeNull();
  });

  it("given an unmapped liability distribution and no default, should refuse to post", () => {
    // Arrange
    const input: ObligationPostingInput = {
      ...baseInput,
      defaultLiabilityAccountId: null,
      distributions: [{ id: "d1", name: "Marja", percentage: 100, type: "Liability" }],
    };

    // Act
    const lines = buildObligationPostingLines(input);

    // Assert
    expect(lines).toBeNull();
  });
});

describe("buildObligationRevisionKey", () => {
  const source = {
    amount: 1000,
    payment_mode: "Cash",
    received_date: "2026-06-15",
    obligation_type_id: "ot-1",
    mujtahid_representative_id: "rep-1",
  };

  it("given identical posting fields, should return the same key when the mode casing differs", () => {
    // Arrange
    const other = { ...source, payment_mode: " cash " };

    // Act
    const key = buildObligationRevisionKey(source);

    // Assert
    expect(buildObligationRevisionKey(other)).toBe(key);
  });

  it("given a changed amount, should return a different key when compared", () => {
    // Arrange
    const edited = { ...source, amount: 1200 };

    // Act
    const key = buildObligationRevisionKey(edited);

    // Assert
    expect(key).not.toBe(buildObligationRevisionKey(source));
  });

  it("given a changed payment mode or date, should return a different key when compared", () => {
    // Arrange
    const baseKey = buildObligationRevisionKey(source);

    // Act
    const modeKey = buildObligationRevisionKey({ ...source, payment_mode: "Online" });
    const dateKey = buildObligationRevisionKey({ ...source, received_date: "2026-06-16" });

    // Assert
    expect(modeKey).not.toBe(baseKey);
    expect(dateKey).not.toBe(baseKey);
    expect(buildObligationRevisionKey({ ...source, debit_account_id: "acc-2" })).not.toBe(baseKey);
  });
});

describe("cash vs bank debit account classification", () => {
  const cash = { id: "c1", code: "10100", name: "Cash", type: "Asset", subtype: "Cash & Bank" };
  const petty = {
    id: "c2",
    code: "10200",
    name: "Petty Cash",
    type: "Asset",
    subtype: "Cash & Bank",
  };
  const bank = {
    id: "b1",
    code: "10300",
    name: "Bank Accounts",
    type: "Asset",
    subtype: "Cash & Bank",
  };
  const customBank = {
    id: "b2",
    code: "10310",
    name: "Meezan Bank",
    type: "Asset",
    subtype: "Cash & Bank",
  };
  const ar = {
    id: "a1",
    code: "11100",
    name: "Accounts Receivable",
    type: "Asset",
    subtype: "Current Assets",
  };

  it("classifies cash and bank accounts without mixing them", () => {
    expect(isObligationCashAccount(cash)).toBe(true);
    expect(isObligationCashAccount(petty)).toBe(true);
    expect(isObligationCashAccount(bank)).toBe(false);
    expect(isObligationBankAccount(bank)).toBe(true);
    expect(isObligationBankAccount(customBank)).toBe(true);
    expect(isObligationBankAccount(cash)).toBe(false);
    expect(isObligationCashAccount(ar)).toBe(false);
    expect(isObligationBankAccount(ar)).toBe(false);
  });

  it("matches payment mode to account kind", () => {
    expect(isDebitAccountValidForPaymentMode(cash, "Cash")).toBe(true);
    expect(isDebitAccountValidForPaymentMode(bank, "Cash")).toBe(false);
    expect(isDebitAccountValidForPaymentMode(bank, "Online")).toBe(true);
    expect(isDebitAccountValidForPaymentMode(cash, "Online")).toBe(false);
  });
});
