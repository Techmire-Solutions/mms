import { describe, expect, it } from "vitest";
import type { Invoice, Payment } from "../finance/financeModuleManifest.js";
import { paginateFinanceInvoices, paginateFinancePayments } from "../finance/financeListQuery.js";

const invoice: Invoice = {
  id: "inv-1",
  studentId: "student-1",
  studentName: "Student One",
  class: "Class A",
  session: "2026",
  baseFee: 100,
  discountType: null,
  discountValue: 0,
  discountAmt: 0,
  finalAmt: 100,
  status: "pending",
  dueDate: "2026-08-01",
  paidDate: null,
  method: null,
  paidAmt: 0,
};

const payment: Payment = {
  id: "pay-1",
  invoiceId: invoice.id,
  studentName: invoice.studentName,
  amount: 50,
  date: "2026-07-27",
  method: "Cash",
  note: "First installment",
};

describe("finance list pagination", () => {
  it("filters invoices across student and class fields", () => {
    expect(paginateFinanceInvoices([invoice], { search: "class a" }).invoices).toEqual([invoice]);
  });

  it("filters invoices by status list and student", () => {
    const paid: Invoice = { ...invoice, id: "inv-2", status: "paid" };
    const other: Invoice = { ...invoice, id: "inv-3", studentId: "student-2" };
    const all = [invoice, paid, other];

    expect(paginateFinanceInvoices(all, { status: "pending,overdue" }).total).toBe(2);
    expect(
      paginateFinanceInvoices(all, { status: "pending", studentId: "student-1" }).invoices,
    ).toEqual([invoice]);
    expect(paginateFinanceInvoices(all, { status: "nonsense" }).total).toBe(0);
    expect(paginateFinanceInvoices(all, { status: " " }).total).toBe(3);
  });

  it("filters payments and clamps page size", () => {
    const result = paginateFinancePayments([payment], { search: "installment", limit: 999 });
    expect(result.payments).toEqual([payment]);
    expect(result.limit).toBe(100);
  });
});
