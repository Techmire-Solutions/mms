import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PaymentLogHeader, PaymentMethodSummary } from "./PaymentsListFilters";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("PaymentsListFilters", () => {
  it("labels the payment-method summary as a group", () => {
    const html = renderToStaticMarkup(
      <PaymentMethodSummary
        paymentsByMethod={{}}
        methodConfig={{}}
        formatCurrency={(amount) => String(amount)}
      />,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    const group = doc.querySelector('[role="group"]');

    expect(group).not.toBeNull();
    expect(group?.getAttribute("aria-label")).toBe("finance.paymentsByMethod");
  });

  it("stretches the payment log header across the list row", () => {
    const html = renderToStaticMarkup(
      <PaymentLogHeader totalPaid={0} formatCurrency={(amount) => String(amount)} />,
    );

    expect(html).toContain("w-full");
    expect(html).toContain("sm:flex-1");
  });
});
