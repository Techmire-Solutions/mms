import { describe, expect, it } from "vitest";
import { buildFinancePaymentWorkColumnRegistry } from "./moduleColumnFinanceAcademicRegistries.js";

const labels = {
  date: "Date",
  student: "Student",
  invoice: "Invoice",
  amount: "Amount",
  method: "Method",
  receivedBy: "Received by",
  note: "Note",
};

describe("finance payment default columns", () => {
  it("hides the free-text note to keep the payment log inside a desktop row", () => {
    const registry = buildFinancePaymentWorkColumnRegistry(labels);
    const enabled = registry.filter((column) => column.enabled).map((column) => column.key);

    expect(enabled).toEqual(["date", "student", "invoice", "amount", "method", "receivedBy"]);
    expect(registry.find((column) => column.key === "note")?.enabled).toBe(false);
  });
});
