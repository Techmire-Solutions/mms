import { describe, expect, it, vi, beforeEach } from "vitest";

const mockAccountingRepo = vi.hoisted(() => ({
  // The generated-posting path now runs the same postability guard as the manual
  // paths; these suites stub the lookup so they stay pure orchestration tests.
  lockPostableAccounts: vi.fn(async (_tenant: string, ids: string[]) =>
    ids.map((id) => ({ id, isActive: true, hasChildren: false })),
  ),
  bulkSaveEntries: vi.fn(),
  findEntryById: vi.fn(),
  findEntryIdBySource: vi.fn(),
  saveEntry: vi.fn(),
}));

const mockLedgerOpsRepo = vi.hoisted(() => ({
  getPostingRules: vi.fn(),
}));

const mockAccountsRepo = vi.hoisted(() => ({
  listAccountsByWorkspace: vi.fn(),
}));

const mockFiscalYearsRepo = vi.hoisted(() => ({
  listFiscalYearsByWorkspace: vi.fn(),
}));

const mockWakalaRepo = vi.hoisted(() => ({
  listWakalaTypesByWorkspace: vi.fn(),
}));

const mockDistributionsRepo = vi.hoisted(() => ({
  listObligationDistributionsByWorkspace: vi.fn(),
}));

vi.mock("../repository/accountingRepository.js", () => mockAccountingRepo);
// Generated postings now append an audit row in the same transaction.
vi.mock("@mms/be-core/audit", () => ({
  recordModernAuditEvent: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../repository/accountingLedgerOpsRepository.js", () => mockLedgerOpsRepo);
vi.mock("../repository/accountingAccountsRepository.js", () => mockAccountsRepo);
vi.mock("../repository/accountingFiscalYearsRepository.js", () => mockFiscalYearsRepo);
vi.mock("@mms/be-core/realtime", () => ({ broadcastTenantUpdate: vi.fn() }));
// Generated entries dated "today" take the workspace business day; stub it so this
// suite stays a pure orchestration test (no DB connection).
vi.mock("../repository/workspaceDay.js", () => ({
  workspaceTodayIso: vi.fn().mockResolvedValue("2026-05-01"),
}));
// The posting guard reads the monthly lock; stub it so these stay pure
// orchestration tests (no DB connection).
vi.mock("../repository/accountingPostingPeriodsRepository.js", () => ({
  findClosedPostingPeriodForDate: vi.fn().mockResolvedValue(null),
}));

import { configureObligationVoucherPort } from "../ports/obligationVoucher.js";
import {
  syncObligationJournal,
  tryPostObligationArchiveJournal,
  tryPostObligationJournal,
  tryPostObligationRestoreJournal,
} from "../ledgerPosting/obligationPostingService.js";
import { obligationEntrySourceId } from "../ledgerPosting/obligationPostingSources.js";
import type { ObligationCollection } from "@mms/contracts";

// The wakala/distribution reads cross into the obligations domain, so they are
// injected through the port rather than imported directly.
configureObligationVoucherPort({
  findObligationCollectionById: vi.fn(),
  listWakalaTypesByWorkspace: mockWakalaRepo.listWakalaTypesByWorkspace,
  listObligationDistributionsByWorkspace:
    mockDistributionsRepo.listObligationDistributionsByWorkspace,
});

const OPEN_YEAR = {
  id: "fy-1",
  label: "2026",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  status: "active",
};

const FIRST_EPOCH_SUFFIX = obligationEntrySourceId("oc-101", 0).slice(-8);

describe("obligationPostingService", () => {
  const collection: ObligationCollection = {
    id: "oc-101",
    receipt_no: "REC-101",
    received_date: "2026-06-15",
    amount: 1000,
    currency_id: "usd",
    payment_mode: "Cash",
    debit_account_id: "acc-cash",
    obligation_type_id: "ot-khums",
    mujtahid_representative_id: "rep-1",
    sender_id: "cnt-1",
    received_by: "usr-1",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockFiscalYearsRepo.listFiscalYearsByWorkspace.mockResolvedValue([OPEN_YEAR]);
    mockAccountingRepo.findEntryIdBySource.mockResolvedValue(null);
    mockAccountingRepo.saveEntry.mockResolvedValue(undefined);
    mockLedgerOpsRepo.getPostingRules.mockResolvedValue({
      cashAccountId: "acc-cash",
      bankAccountId: "acc-bank",
      incomeAccountId: "acc-income",
    });
    mockAccountsRepo.listAccountsByWorkspace.mockResolvedValue([
      { id: "acc-cash", code: "10100", name: "Cash", type: "Asset", subtype: "Cash" },
      { id: "acc-bank", code: "10300", name: "Bank", type: "Asset", subtype: "Bank" },
      {
        id: "acc-income",
        code: "41000",
        name: "General Income",
        type: "Revenue",
        subtype: "Income",
      },
      {
        id: "acc-liab",
        code: "21000",
        name: "Wakala Payable",
        type: "Liability",
        subtype: "Payables",
      },
      {
        id: "acc-marja",
        code: "21200",
        name: "Marja Share Payable",
        type: "Liability",
        subtype: "Payables",
      },
    ]);
    mockWakalaRepo.listWakalaTypesByWorkspace.mockResolvedValue([
      { id: "wt-1", obligation_type_id: "ot-khums", mujtahid_representative_id: "rep-1" },
    ]);
    mockDistributionsRepo.listObligationDistributionsByWorkspace.mockResolvedValue([
      {
        id: "d1",
        name: "Madrassah Share",
        percentage: 50,
        type: "Income",
        wakala_type_id: "wt-1",
        account_id: "acc-income",
      },
      {
        id: "d2",
        name: "Marja Share",
        percentage: 50,
        type: "Liability",
        wakala_type_id: "wt-1",
        account_id: "acc-marja",
      },
    ]);
  });

  it("posts a balanced Dr Cash / Cr Distributions journal entry", async () => {
    await tryPostObligationJournal("tenant-1", collection);

    expect(mockAccountingRepo.saveEntry).toHaveBeenCalledTimes(1);
    const [, saved] = mockAccountingRepo.saveEntry.mock.calls[0];
    expect(saved.source_type).toBe("obligation");
    expect(saved.source_id).toBe(obligationEntrySourceId("oc-101", 0));
    expect(saved.ref).toBe("REC-101");
    expect(saved.lines).toHaveLength(3);

    // Dr Cash 1000
    expect(saved.lines[0].account_id).toBe("acc-cash");
    expect(saved.lines[0].debit).toBe(1000);
    expect(saved.lines[0].credit).toBe(0);

    // Cr Madrassah 500 (explicitly acc-income)
    expect(saved.lines[1].account_id).toBe("acc-income");
    expect(saved.lines[1].credit).toBe(500);

    // Cr Marja 500 (explicitly acc-marja)
    expect(saved.lines[2].account_id).toBe("acc-marja");
    expect(saved.lines[2].credit).toBe(500);
  });

  it("given an applied commission snapshot, should keep liability intact, deduct commission from income only, and credit the remainder to income", async () => {
    // Arrange
    const withCommission: ObligationCollection = {
      ...collection,
      reference_id: "cnt-ref",
      commission_applied: true,
      commission_percentage: 10,
      commission_account_id: "acc-liab",
    };

    // Act
    await tryPostObligationJournal("tenant-1", withCommission);

    // Assert
    const [, saved] = mockAccountingRepo.saveEntry.mock.calls[0];
    expect(
      saved.lines.map((line: { account_id: string; debit: number; credit: number }) => [
        line.account_id,
        line.debit,
        line.credit,
      ]),
    ).toEqual([
      ["acc-cash", 1000, 0],
      ["acc-marja", 0, 500],
      ["acc-liab", 0, 50],
      ["acc-income", 0, 450],
    ]);
  });

  it("given an applied commission on a 100% liability wakala, should reject posting with obligation_commission_no_income", async () => {
    // Arrange
    mockDistributionsRepo.listObligationDistributionsByWorkspace.mockResolvedValue([
      {
        id: "d-only-liab",
        name: "Marja Share",
        percentage: 100,
        type: "Liability",
        wakala_type_id: "wt-1",
        account_id: "acc-marja",
      },
    ]);
    const withCommission: ObligationCollection = {
      ...collection,
      reference_id: "cnt-ref",
      commission_applied: true,
      commission_percentage: 20,
      commission_account_id: "acc-liab",
    };

    // Act & Assert
    await expect(tryPostObligationJournal("tenant-1", withCommission)).rejects.toMatchObject({
      code: "obligation_commission_no_income",
    });
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given commission not applied, should distribute 100% per the wakala even with a stale snapshot", async () => {
    // Arrange
    const declined: ObligationCollection = {
      ...collection,
      commission_applied: false,
      commission_percentage: 10,
      commission_account_id: "acc-liab",
    };

    // Act
    await tryPostObligationJournal("tenant-1", declined);

    // Assert
    const [, saved] = mockAccountingRepo.saveEntry.mock.calls[0];
    expect(saved.lines).toHaveLength(3);
    expect(saved.lines[1].credit).toBe(500);
    expect(saved.lines[2].credit).toBe(500);
  });

  it("routes debit to selected Bank account when payment_mode is Online", async () => {
    const bankCollection = {
      ...collection,
      payment_mode: "Online" as const,
      debit_account_id: "acc-bank",
    };
    await tryPostObligationJournal("tenant-1", bankCollection);

    expect(mockAccountingRepo.saveEntry).toHaveBeenCalledTimes(1);
    const [, saved] = mockAccountingRepo.saveEntry.mock.calls[0];
    expect(saved.lines[0].account_id).toBe("acc-bank");
    expect(saved.lines[0].debit).toBe(1000);
  });

  it("rejects posting when workspace has no chart of accounts", async () => {
    mockAccountsRepo.listAccountsByWorkspace.mockResolvedValue([]);
    await expect(tryPostObligationJournal("tenant-1", collection)).rejects.toThrow(
      /no chart of accounts/i,
    );
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given a collection with no debit_account_id, should reject posting instead of assuming an account", async () => {
    const missingDebit = { ...collection, debit_account_id: null };

    await expect(tryPostObligationJournal("tenant-1", missingDebit)).rejects.toThrow(/not mapped/i);
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given a distribution with no mapped account_id, should reject posting instead of assuming a default", async () => {
    mockDistributionsRepo.listObligationDistributionsByWorkspace.mockResolvedValue([
      { id: "d1", name: "Unmapped", percentage: 100, type: "Income", wakala_type_id: "wt-1" },
    ]);

    await expect(tryPostObligationJournal("tenant-1", collection)).rejects.toThrow(/not mapped/i);
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given a distribution mapped to an account outside the chart, should reject posting", async () => {
    // Arrange
    mockDistributionsRepo.listObligationDistributionsByWorkspace.mockResolvedValue([
      {
        id: "d1",
        name: "Stale",
        percentage: 100,
        type: "Income",
        wakala_type_id: "wt-1",
        account_id: "acc-deleted",
      },
    ]);

    // Act & Assert
    await expect(tryPostObligationJournal("tenant-1", collection)).rejects.toThrow(/not mapped/i);
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given a collection that already posted, should not post again when created twice", async () => {
    // Arrange
    mockAccountingRepo.findEntryIdBySource.mockImplementation(
      async (_tenant: string, sourceType: string) =>
        sourceType === "obligation" ? "je-existing" : null,
    );

    // Act
    await tryPostObligationJournal("tenant-1", collection);

    // Assert
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given an unchanged save, should leave the ledger alone when syncing", async () => {
    // Arrange
    const previous = { ...collection };

    // Act
    await syncObligationJournal("tenant-1", collection, previous);

    // Assert
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given an edited amount, should reverse the stale entry and post the correction", async () => {
    // Arrange
    const postedSourceIds = new Set<string>();
    mockAccountingRepo.findEntryIdBySource.mockImplementation(
      async (_tenant: string, sourceType: string, sourceId: string) => {
        if (sourceType !== "obligation") return null;
        return postedSourceIds.has(sourceId) ? "je-existing" : null;
      },
    );
    await tryPostObligationJournal("tenant-1", collection);
    const originalSourceId = mockAccountingRepo.saveEntry.mock.calls[0][1].source_id as string;
    postedSourceIds.add(originalSourceId);
    mockAccountingRepo.findEntryById.mockResolvedValue({
      id: "je-existing",
      lines: [
        { id: "l1", account_id: "acc-cash", debit: 1000, credit: 0, description: "Dr" },
        { id: "l2", account_id: "acc-income", debit: 0, credit: 1000, description: "Cr" },
      ],
    });
    mockAccountingRepo.saveEntry.mockClear();

    // Act
    await syncObligationJournal("tenant-1", { ...collection, amount: 1200 }, collection);

    // Assert
    const saved = mockAccountingRepo.saveEntry.mock.calls.map((call) => call[1]);
    expect(saved).toHaveLength(2);
    expect(saved[0].source_type).toBe("reversal");
    expect(saved[0].lines[0].credit).toBe(1000);
    expect(saved[1].source_type).toBe("obligation");
    expect(saved[1].source_id).not.toBe(originalSourceId);
    expect(saved[1].lines[0].debit).toBe(1200);
    // Date semantics (documented, previously untested): the correction's reversal posts on the
    // workspace business day, while the replacement keeps the receipt's own date — so editing a
    // receipt never moves the corrected entry into a different period than the receipt itself.
    expect(saved[0].date).toBe("2026-05-01");
    expect(saved[1].date).toBe(collection.received_date);
  });

  it("given an archived collection, should reverse its posting when archiving", async () => {
    // Arrange
    mockAccountingRepo.findEntryIdBySource.mockImplementation(
      async (_tenant: string, sourceType: string, sourceId: string) =>
        sourceType === "obligation" && sourceId.endsWith(FIRST_EPOCH_SUFFIX) ? "je-existing" : null,
    );
    mockAccountingRepo.findEntryById.mockResolvedValue({
      id: "je-existing",
      lines: [
        { id: "l1", account_id: "acc-cash", debit: 1000, credit: 0, description: "Dr" },
        { id: "l2", account_id: "acc-income", debit: 0, credit: 1000, description: "Cr" },
      ],
    });

    // Act
    await tryPostObligationArchiveJournal("tenant-1", {
      ...collection,
      deletedAt: "2026-07-01T00:00:00.000Z",
    });

    // Assert
    expect(mockAccountingRepo.saveEntry).toHaveBeenCalledTimes(1);
    const [, saved] = mockAccountingRepo.saveEntry.mock.calls[0];
    expect(saved.source_type).toBe("reversal");
    expect(saved.lines[0].debit).toBe(0);
    expect(saved.lines[0].credit).toBe(1000);
  });

  it("given a collection that never posted, should not reverse anything when archiving", async () => {
    // Arrange
    mockAccountingRepo.findEntryIdBySource.mockResolvedValue(null);

    // Act
    await tryPostObligationArchiveJournal("tenant-1", {
      ...collection,
      deletedAt: "2026-07-01T00:00:00.000Z",
    });

    // Assert
    expect(mockAccountingRepo.saveEntry).not.toHaveBeenCalled();
  });

  it("given an archived collection being restored, should re-apply its original posting", async () => {
    // Arrange
    const archivedAt = "2026-07-01T00:00:00.000Z";
    mockAccountingRepo.findEntryIdBySource.mockImplementation(
      async (_tenant: string, sourceType: string, sourceId: string) => {
        if (sourceType === "obligation" && sourceId.endsWith(FIRST_EPOCH_SUFFIX)) {
          return "je-existing";
        }
        return sourceType === "reversal" && sourceId.startsWith("archive-") ? "je-archive" : null;
      },
    );
    mockAccountingRepo.findEntryById.mockResolvedValue({
      id: "je-existing",
      lines: [
        { id: "l1", account_id: "acc-cash", debit: 1000, credit: 0, description: "Dr" },
        { id: "l2", account_id: "acc-income", debit: 0, credit: 1000, description: "Cr" },
      ],
    });

    // Act
    await tryPostObligationRestoreJournal("tenant-1", collection, archivedAt);

    // Assert
    expect(mockAccountingRepo.saveEntry).toHaveBeenCalledTimes(1);
    const [, saved] = mockAccountingRepo.saveEntry.mock.calls[0];
    expect(saved.lines[0].debit).toBe(1000);
    expect(saved.lines[1].credit).toBe(1000);
  });
});
