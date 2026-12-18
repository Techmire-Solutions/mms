import { describe, expect, it, vi } from "vitest";
import { guardReceipts } from "@mms/mod-obligations/backend/use-cases";
import type { ObligationsRepository } from "@mms/mod-obligations/backend/repository";
import type { ObligationCollection } from "@mms/contracts";

const receipt = (overrides: Partial<ObligationCollection> = {}): ObligationCollection =>
  ({
    id: "oc-1",
    receipt_no: "OBL-1",
    received_date: "2026-09-01",
    sender_id: "c-1",
    reference_id: null,
    amount: 100,
    currency_id: "PKR",
    payment_mode: "Cash",
    debit_account_id: "a-cash",
    obligation_type_id: "type-1",
    mujtahid_representative_id: "rep-1",
    received_by: "u-1",
    ...overrides,
  }) as ObligationCollection;

function repoWith(
  eligibleDebitAccountIds: unknown,
  previous: Partial<ObligationCollection>[] = [],
): ObligationsRepository {
  const repo: Partial<ObligationsRepository> = {
    listWakalaTypesByWorkspace: vi
      .fn()
      .mockResolvedValue([
        { id: "wt-1", mujtahid_representative_id: "rep-1", obligation_type_id: "type-1" },
      ]),
    getPreferences: vi.fn().mockResolvedValue({ eligibleDebitAccountIds }),
    findObligationCollectionsByIds: vi.fn().mockResolvedValue(previous),
  };
  return repo as ObligationsRepository;
}

describe("guardReceipts — Setup-selected debit accounts", () => {
  it("accepts any account when Setup has no selection for the payment mode", async () => {
    const repo = repoWith({ Cash: [], Online: ["a-bank"] });
    await expect(
      guardReceipts(repo, "demo", [receipt({ debit_account_id: "a-petty" })]),
    ).resolves.toBeUndefined();
    expect(repo.findObligationCollectionsByIds).not.toHaveBeenCalled();
  });

  it("accepts a selected account without reading stored receipts", async () => {
    const repo = repoWith({ Cash: ["a-cash"], Online: [] });
    await expect(guardReceipts(repo, "demo", [receipt()])).resolves.toBeUndefined();
    expect(repo.findObligationCollectionsByIds).not.toHaveBeenCalled();
  });

  it("rejects an account Setup did not select for the payment mode", async () => {
    const repo = repoWith({ Cash: ["a-cash"], Online: [] });
    await expect(
      guardReceipts(repo, "demo", [receipt({ id: "oc-new", debit_account_id: "a-petty" })]),
    ).rejects.toMatchObject({ code: "obligation_debit_account_not_eligible" });
  });

  it("checks the bank list for Online receipts", async () => {
    const repo = repoWith({ Cash: ["a-petty"], Online: ["a-bank"] });
    await expect(
      guardReceipts(repo, "demo", [
        receipt({ id: "oc-new", payment_mode: "Online", debit_account_id: "a-petty" }),
      ]),
    ).rejects.toMatchObject({ code: "obligation_debit_account_not_eligible" });
  });

  it("lets an existing receipt keep the account it already debits", async () => {
    const repo = repoWith({ Cash: ["a-cash"], Online: [] }, [
      { id: "oc-1", debit_account_id: "a-petty" },
    ]);
    await expect(
      guardReceipts(repo, "demo", [receipt({ debit_account_id: "a-petty", amount: 250 })]),
    ).resolves.toBeUndefined();
    expect(repo.findObligationCollectionsByIds).toHaveBeenCalledWith("demo", ["oc-1"], {
      deleted: "all",
    });
  });

  it("rejects switching an existing receipt to a different unselected account", async () => {
    const repo = repoWith({ Cash: ["a-cash"], Online: [] }, [
      { id: "oc-1", debit_account_id: "a-cash" },
    ]);
    await expect(
      guardReceipts(repo, "demo", [receipt({ debit_account_id: "a-petty" })]),
    ).rejects.toMatchObject({ code: "obligation_debit_account_not_eligible" });
  });
});
