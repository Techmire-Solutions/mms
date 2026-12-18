import { describe, expect, it } from "vitest";
import {
  EMPTY_OBLIGATION_ELIGIBLE_DEBIT_ACCOUNTS,
  filterEligibleObligationDebitAccounts,
  isDebitAccountEligibleForObligation,
  normalizeObligationEligibleDebitAccounts,
} from "./obligationsDebitAccountEligibility.js";

const cash = { id: "a-cash", code: "10100", name: "Cash in Hand", type: "Asset" };
const petty = { id: "a-petty", code: "10200", name: "Petty Cash", type: "Asset" };
const bank = { id: "a-bank", code: "10300", name: "Meezan Bank", type: "Asset", subtype: "bank" };
const bank2 = { id: "a-bank2", code: "10310", name: "HBL Bank", type: "Asset", subtype: "bank" };
const income = { id: "a-inc", code: "40000", name: "Donations", type: "Income" };
const accounts = [petty, bank2, income, cash, bank];

describe("normalizeObligationEligibleDebitAccounts", () => {
  it("defaults to unrestricted empty lists for malformed input", () => {
    expect(normalizeObligationEligibleDebitAccounts(undefined)).toEqual({ Cash: [], Online: [] });
    expect(normalizeObligationEligibleDebitAccounts("x")).toEqual({ Cash: [], Online: [] });
    expect(normalizeObligationEligibleDebitAccounts({ Cash: "a" })).toEqual({
      Cash: [],
      Online: [],
    });
  });

  it("trims, drops blanks and non-strings, and de-duplicates ids", () => {
    expect(
      normalizeObligationEligibleDebitAccounts({
        Cash: [" a-cash ", "a-cash", "", 3, null],
        Online: ["a-bank"],
        Other: ["ignored"],
      }),
    ).toEqual({ Cash: ["a-cash"], Online: ["a-bank"] });
  });
});

describe("isDebitAccountEligibleForObligation", () => {
  it("allows any account when nothing is configured for the payment mode", () => {
    expect(
      isDebitAccountEligibleForObligation(
        "a-petty",
        "Cash",
        EMPTY_OBLIGATION_ELIGIBLE_DEBIT_ACCOUNTS,
      ),
    ).toBe(true);
  });

  it("allows only the configured ids for the payment mode", () => {
    const eligible = { Cash: ["a-cash"], Online: [] };
    expect(isDebitAccountEligibleForObligation("a-cash", "Cash", eligible)).toBe(true);
    expect(isDebitAccountEligibleForObligation("a-petty", "cash", eligible)).toBe(false);
    expect(isDebitAccountEligibleForObligation("a-bank", "Online", eligible)).toBe(true);
  });

  it("maps every non-cash mode to the Online (bank) list", () => {
    const eligible = { Cash: [], Online: ["a-bank"] };
    expect(isDebitAccountEligibleForObligation("a-bank2", "Online", eligible)).toBe(false);
    expect(isDebitAccountEligibleForObligation("a-bank", "online", eligible)).toBe(true);
  });
});

describe("filterEligibleObligationDebitAccounts", () => {
  it("returns every account of the mode's type when unrestricted", () => {
    const ids = filterEligibleObligationDebitAccounts(
      accounts,
      "Cash",
      EMPTY_OBLIGATION_ELIGIBLE_DEBIT_ACCOUNTS,
    ).map((a) => a.id);
    expect(ids).toEqual(["a-petty", "a-cash"]);
  });

  it("returns only configured accounts of the mode's type", () => {
    const eligible = { Cash: ["a-cash", "a-bank"], Online: ["a-bank2"] };
    expect(
      filterEligibleObligationDebitAccounts(accounts, "Cash", eligible).map((a) => a.id),
    ).toEqual(["a-cash"]);
    expect(
      filterEligibleObligationDebitAccounts(accounts, "Online", eligible).map((a) => a.id),
    ).toEqual(["a-bank2"]);
  });

  it("keeps an explicitly retained id (an existing receipt's account) of the right type", () => {
    const eligible = { Cash: ["a-cash"], Online: [] };
    expect(
      filterEligibleObligationDebitAccounts(accounts, "Cash", eligible, {
        retainAccountId: "a-petty",
      }).map((a) => a.id),
    ).toEqual(["a-petty", "a-cash"]);
    expect(
      filterEligibleObligationDebitAccounts(accounts, "Cash", eligible, {
        retainAccountId: "a-bank",
      }).map((a) => a.id),
    ).toEqual(["a-cash"]);
  });

  it("returns no accounts when every configured id is stale", () => {
    const eligible = { Cash: ["deleted-id"], Online: [] };
    expect(filterEligibleObligationDebitAccounts(accounts, "Cash", eligible)).toEqual([]);
  });
});
