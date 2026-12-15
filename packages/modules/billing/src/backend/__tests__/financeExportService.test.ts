import { ensureAppLanguagePack, translateTransferLabel } from "@mms/contracts";
import { describe, expect, it, vi } from "vitest";

const mockListInvoicesPage = vi.fn();

vi.mock("../repository/financeRepositoryAdapter.js", () => ({
  financeRepository: {
    listInvoicesPage: (...args: unknown[]) => mockListInvoicesPage(...args),
  },
}));

import { buildFinanceCsvExport } from "../services/financeExportService.js";

const invoice = {
  id: "inv-1",
  invoiceNumber: "INV-1",
  studentName: "Ali",
  dueDate: "2026-01-01",
  finalAmt: 100,
  status: "pending",
  method: "Cash",
};

describe("finance CSV export", () => {
  it("resolves headers from the transfer manifest instead of client labels", async () => {
    mockListInvoicesPage.mockResolvedValue({ invoices: [invoice], hasMore: false });

    const result = await buildFinanceCsvExport(
      {},
      {
        columns: [{ id: "invoiceNumber", label: "Injected Header" }],
        filename: "invoices.csv",
        viewerRole: "admin",
      },
      "demo",
    );

    expect(result.csv.split("\n")[0]).toContain("Invoice Number");
    expect(result.csv).not.toContain("Injected Header");
  });

  it("drops a client-selected column outside the manifest catalog", async () => {
    mockListInvoicesPage.mockResolvedValue({ invoices: [invoice], hasMore: false });

    const result = await buildFinanceCsvExport(
      {},
      {
        columns: [{ id: "rawInternalColumn", label: "Raw Internal Column" }],
        filename: "invoices.csv",
        viewerRole: "admin",
      },
      "demo",
    );

    expect(result.csv.split("\n")[0]).not.toContain("Raw Internal Column");
  });
  it("localizes headers for the requested UI language", async () => {
    await ensureAppLanguagePack("ar");
    mockListInvoicesPage.mockResolvedValue({ invoices: [invoice], hasMore: false });

    const result = await buildFinanceCsvExport(
      {},
      { language: "ar", filename: "invoices.csv", viewerRole: "admin" },
      "demo",
    );

    expect(result.csv).toContain(translateTransferLabel("Invoice Number", "ar"));
    expect(result.csv).not.toContain("Invoice Number");
  });
});
