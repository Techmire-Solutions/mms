import { describe, expect, it, vi } from "vitest";
import type { ObligationCollection, ObligationContactCommission } from "@mms/contracts";
import {
  applyCommissionSnapshots,
  resolveCommissionSnapshot,
} from "@mms/mod-obligations/backend/use-cases";
import type { ObligationsRepository } from "@mms/mod-obligations/backend/repository";

const RATES: ObligationContactCommission[] = [
  { id: "cm-1", contact_id: "ct-ref", percentage: 10, account_id: "acc-commission" },
];

function receipt(overrides: Partial<ObligationCollection> = {}): ObligationCollection {
  return {
    id: "oc-1",
    receipt_no: "OBL-1",
    received_date: "2026-12-18",
    sender_id: "ct-sender",
    reference_id: "ct-ref",
    amount: 1000,
    currency_id: "cur1",
    payment_mode: "Cash",
    obligation_type_id: "ot-1",
    mujtahid_representative_id: "rep-1",
    debit_account_id: "acc-cash",
    received_by: "u-1",
    ...overrides,
  };
}

describe("resolveCommissionSnapshot", () => {
  it("given commission applied for a configured contact, should snapshot the server rate and account", () => {
    // Arrange
    const record = receipt({ commission_applied: true, commission_percentage: 99 });

    // Act
    const snapshot = resolveCommissionSnapshot(record, null, RATES);

    // Assert
    expect(snapshot).toEqual({
      commission_applied: true,
      commission_percentage: 10,
      commission_account_id: "acc-commission",
    });
  });

  it("given commission applied for a contact with no rate, should reject with a validation error", () => {
    // Arrange
    const record = receipt({ commission_applied: true, reference_id: "ct-other" });

    // Act
    const act = () => resolveCommissionSnapshot(record, null, RATES);

    // Assert
    expect(act).toThrow(/no commission rate configured/);
  });

  it("given commission declined, should clear any client-supplied snapshot", () => {
    // Arrange
    const record = receipt({
      commission_applied: false,
      commission_percentage: 10,
      commission_account_id: "acc-commission",
    });

    // Act
    const snapshot = resolveCommissionSnapshot(record, null, RATES);

    // Assert
    expect(snapshot).toEqual({
      commission_applied: false,
      commission_percentage: null,
      commission_account_id: null,
    });
  });

  it("given an edit of an applied receipt with the same reference, should keep the posted snapshot after the rate changed", () => {
    // Arrange
    const previous = receipt({
      commission_applied: true,
      commission_percentage: 5,
      commission_account_id: "acc-old",
    });

    // Act
    const snapshot = resolveCommissionSnapshot(
      { commission_applied: true, reference_id: "ct-ref" },
      previous,
      RATES,
    );

    // Assert
    expect(snapshot).toEqual({
      commission_applied: true,
      commission_percentage: 5,
      commission_account_id: "acc-old",
    });
  });

  it("given an edit that changes the reference contact, should take the new contact's current rate", () => {
    // Arrange
    const previous = receipt({
      reference_id: "ct-before",
      commission_applied: true,
      commission_percentage: 5,
      commission_account_id: "acc-old",
    });

    // Act
    const snapshot = resolveCommissionSnapshot(
      { commission_applied: true, reference_id: "ct-ref" },
      previous,
      RATES,
    );

    // Assert
    expect(snapshot?.commission_percentage).toBe(10);
  });

  it("given a payload silent about commission, should keep the stored snapshot or leave a new row as sent", () => {
    // Arrange
    const previous = receipt({
      commission_applied: true,
      commission_percentage: 5,
      commission_account_id: "acc-old",
    });

    // Act
    const edited = resolveCommissionSnapshot({ reference_id: "ct-ref" }, previous, RATES);
    const created = resolveCommissionSnapshot({ reference_id: "ct-ref" }, null, RATES);

    // Assert
    expect(edited).toEqual({
      commission_applied: true,
      commission_percentage: 5,
      commission_account_id: "acc-old",
    });
    expect(created).toBeNull();
  });

  it("given a payload silent about commission that changes or clears the reference contact, should clear the old contact's snapshot", () => {
    // Arrange
    const previous = receipt({
      reference_id: "ct-ref",
      commission_applied: true,
      commission_percentage: 5,
      commission_account_id: "acc-old",
    });

    // Act
    const changed = resolveCommissionSnapshot({ reference_id: "ct-other" }, previous, RATES);
    const cleared = resolveCommissionSnapshot({ reference_id: null }, previous, RATES);

    // Assert
    expect(changed).toEqual({
      commission_applied: false,
      commission_percentage: null,
      commission_account_id: null,
    });
    expect(cleared).toEqual({
      commission_applied: false,
      commission_percentage: null,
      commission_account_id: null,
    });
  });
});

describe("applyCommissionSnapshots", () => {
  it("given no receipt applies commission, should not load the rates", async () => {
    // Arrange
    const listContactCommissions = vi.fn().mockResolvedValue(RATES);
    const repo = { listContactCommissions } as unknown as ObligationsRepository;
    const record = receipt();

    // Act
    const [saved] = await applyCommissionSnapshots(repo, "demo", [record], new Map());

    // Assert
    expect(saved).toBe(record);
    expect(listContactCommissions).not.toHaveBeenCalled();
  });

  it("given a batch with an applied receipt, should load the rates once and snapshot it", async () => {
    // Arrange
    const listContactCommissions = vi.fn().mockResolvedValue(RATES);
    const repo = { listContactCommissions } as unknown as ObligationsRepository;

    // Act
    const saved = await applyCommissionSnapshots(
      repo,
      "demo",
      [receipt({ commission_applied: true }), receipt({ id: "oc-2" })],
      new Map(),
    );

    // Assert
    expect(listContactCommissions).toHaveBeenCalledTimes(1);
    expect(saved[0]?.commission_percentage).toBe(10);
    expect(saved[1]?.commission_applied).toBeUndefined();
  });
});
