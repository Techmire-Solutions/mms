import { describe, expect, it } from "vitest";
import {
  findObligationContactCommission,
  obligationContactCommissionListSchema,
  obligationContactCommissionRecordSchema,
  splitObligationCommissionCents,
} from "./obligationsCommission.js";

describe("splitObligationCommissionCents", () => {
  it("takes the configured percentage and leaves the remainder for the wakala", () => {
    expect(splitObligationCommissionCents(100_000, 10)).toEqual({
      commissionCents: 10_000,
      remainderCents: 90_000,
    });
  });

  it("rounds half-cents to the nearest cent and keeps the total exact", () => {
    // 2.5% of 101 cents = 2.525 cents, which rounds half-up to 3 cents.
    const split = splitObligationCommissionCents(101, 2.5);
    expect(split.commissionCents).toBe(3);
    expect(split.commissionCents + split.remainderCents).toBe(101);
  });

  it("applies zero commission for a missing, zero or invalid percentage", () => {
    for (const percentage of [null, undefined, 0, -5, Number.NaN]) {
      expect(splitObligationCommissionCents(5_000, percentage)).toEqual({
        commissionCents: 0,
        remainderCents: 5_000,
      });
    }
  });

  it("never takes more than the whole receipt", () => {
    expect(splitObligationCommissionCents(5_000, 150)).toEqual({
      commissionCents: 5_000,
      remainderCents: 0,
    });
  });

  it("returns zeros for a non-positive total", () => {
    expect(splitObligationCommissionCents(0, 10)).toEqual({
      commissionCents: 0,
      remainderCents: 0,
    });
  });
});

describe("findObligationContactCommission", () => {
  const rows = [
    { id: "c1", contact_id: "ct-1", percentage: 5, account_id: "acc-1" },
    { id: "c2", contact_id: "ct-2", percentage: 0, account_id: "acc-2" },
  ];

  it("finds the configured commission for the reference contact", () => {
    expect(findObligationContactCommission(rows, "ct-1")?.id).toBe("c1");
    expect(findObligationContactCommission(rows, " ct-1 ")?.id).toBe("c1");
  });

  it("ignores blank references and zero-percent rows", () => {
    expect(findObligationContactCommission(rows, "")).toBeNull();
    expect(findObligationContactCommission(rows, null)).toBeNull();
    expect(findObligationContactCommission(rows, "ct-2")).toBeNull();
    expect(findObligationContactCommission(rows, "ct-404")).toBeNull();
  });
});

describe("obligation contact commission schemas", () => {
  it("accepts a valid row and rejects out-of-range percentages and unknown keys", () => {
    const row = { id: "c1", contact_id: "ct-1", percentage: 12.5, account_id: "acc-1" };
    expect(obligationContactCommissionRecordSchema.safeParse(row).success).toBe(true);
    expect(
      obligationContactCommissionRecordSchema.safeParse({ ...row, percentage: 0 }).success,
    ).toBe(false);
    expect(
      obligationContactCommissionRecordSchema.safeParse({ ...row, percentage: 100.01 }).success,
    ).toBe(false);
    expect(
      obligationContactCommissionRecordSchema.safeParse({ ...row, account_id: "" }).success,
    ).toBe(false);
    expect(obligationContactCommissionRecordSchema.safeParse({ ...row, extra: 1 }).success).toBe(
      false,
    );
  });

  it("rejects two rows for the same contact in one save", () => {
    const parsed = obligationContactCommissionListSchema.safeParse([
      { id: "c1", contact_id: "ct-1", percentage: 5, account_id: "acc-1" },
      { id: "c2", contact_id: "ct-1", percentage: 6, account_id: "acc-1" },
    ]);
    expect(parsed.success).toBe(false);
  });
});
