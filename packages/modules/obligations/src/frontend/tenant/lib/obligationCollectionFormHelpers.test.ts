import { describe, expect, it } from "vitest";
import {
  eligibleRepsForType,
  previewObligationCommission,
  toObligationCollectionPayload,
  validateObligationCollectionForm,
} from "./obligationCollectionFormHelpers";
import type { ObligationCollectionFormState } from "../components/ObligationCollectionFormFields";

function validForm(
  overrides: Partial<ObligationCollectionFormState> = {},
): ObligationCollectionFormState {
  return {
    receipt_no: "",
    received_date: "2026-09-01",
    sender_id: "c-1",
    reference_id: "",
    amount: "100.00",
    currency_id: "PKR",
    payment_mode: "Cash",
    debit_account_id: "acc-cash-1",
    obligation_type_id: "type-1",
    mujtahid_representative_id: "rep-1",
    received_by: "u-1",
    ...overrides,
  };
}

describe("validateObligationCollectionForm receipt number", () => {
  it("does not require a receipt number when automatic numbering is on", () => {
    const errors = validateObligationCollectionForm(validForm(), false);
    expect(errors.receipt_no).toBeUndefined();
  });

  it("requires a receipt number when automatic numbering is off", () => {
    const errors = validateObligationCollectionForm(validForm({ receipt_no: "" }), true);
    expect(errors.receipt_no).toBe("obligations.form.errors.receiptRequired");
  });

  it("accepts a non-blank receipt number when automatic numbering is off", () => {
    const errors = validateObligationCollectionForm(
      validForm({ receipt_no: "OBL-2026-00001" }),
      true,
    );
    expect(errors.receipt_no).toBeUndefined();
  });

  it("requires a debit account", () => {
    const errors = validateObligationCollectionForm(validForm({ debit_account_id: "" }), false);
    expect(errors.debit_account_id).toBe("obligations.form.errors.debitAccountRequired");
  });
});

describe("eligibleRepsForType wakala completeness filter", () => {
  const reps = [
    { id: "rep-100", name: "Complete Rep", mujtahid_id: "m1" },
    { id: "rep-60", name: "Partial Rep", mujtahid_id: "m1" },
    { id: "rep-0", name: "Empty Rep", mujtahid_id: "m1" },
  ];
  const wakalas = [
    { id: "w-100", obligation_type_id: "ot-1", mujtahid_representative_id: "rep-100" },
    { id: "w-60", obligation_type_id: "ot-1", mujtahid_representative_id: "rep-60" },
    { id: "w-0", obligation_type_id: "ot-1", mujtahid_representative_id: "rep-0" },
  ];
  const distributions = [
    { id: "d1", name: "Share", percentage: 100, wakala_type_id: "w-100", type: "Income" as const },
    { id: "d2", name: "Partial", percentage: 60, wakala_type_id: "w-60", type: "Income" as const },
  ];

  it("excludes reps whose wakala distribution does not equal 100%", () => {
    const eligible = eligibleRepsForType("ot-1", wakalas, reps, distributions);
    expect(eligible.map((r) => r.id)).toEqual(["rep-100"]);
  });
});

describe("obligation collection commission answer", () => {
  it("given a reference contact with a commission rate, should require a Yes/No answer when validating", () => {
    // Arrange
    const unanswered = validForm({ reference_id: "c-ref", commission_applied: "" });

    // Act
    const errors = validateObligationCollectionForm(unanswered, false, true);

    // Assert
    expect(errors.commission_applied).toBe("obligations.form.errors.commissionChoiceRequired");
    expect(
      validateObligationCollectionForm({ ...unanswered, commission_applied: "no" }, false, true)
        .commission_applied,
    ).toBeUndefined();
  });

  it("given no commission rate for the reference, should not ask when validating", () => {
    // Arrange
    const form = validForm({ reference_id: "c-ref" });

    // Act
    const errors = validateObligationCollectionForm(form, false, false);

    // Assert
    expect(errors).toEqual({});
  });

  it("given the user's answer, should send only a boolean commission flag in the payload", () => {
    // Arrange
    const answeredYes = validForm({ reference_id: "c-ref", commission_applied: "yes" });

    // Act
    const applied = toObligationCollectionPayload(answeredYes, true);
    const unavailable = toObligationCollectionPayload(answeredYes, false);
    const declined = toObligationCollectionPayload(
      { ...answeredYes, commission_applied: "no" },
      true,
    );

    // Assert
    expect(applied.commission_applied).toBe(true);
    expect(unavailable.commission_applied).toBe(false);
    expect(declined.commission_applied).toBe(false);
    expect(applied).not.toHaveProperty("commission_percentage");
  });

  it("given a valid amount, should preview the commission and remainder to the cent", () => {
    // Arrange
    const amount = "1000.00";

    // Act
    const preview = previewObligationCommission(amount, 2.5);

    // Assert
    expect(preview).toEqual({ commission: 25, remainder: 975 });
    expect(previewObligationCommission("", 10)).toBeNull();
    expect(previewObligationCommission("12.345", 10)).toBeNull();
  });
});
