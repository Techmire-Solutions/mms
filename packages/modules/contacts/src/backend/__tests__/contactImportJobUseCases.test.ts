import { beforeEach, describe, expect, it, vi } from "vitest";

const mockUpsertContact = vi.fn();
const mockRecordModernAuditEvent = vi.fn();
const mockLoadContactWriteContext = vi.fn();
const mockInvalidateDuplicateScanCache = vi.fn();
const mockBroadcastTenantUpdate = vi.fn();
const mockReconcileContactSystemTags = vi.fn();
const mockTenantUserHasPermission = vi.fn();
const mockInvalidateMultiTierCache = vi.fn();

vi.mock("../use-cases/contactWriteUseCases.js", () => ({
  upsertContact: (...args: unknown[]) => mockUpsertContact(...args),
}));
vi.mock("../use-cases/contactWriteContext.js", () => ({
  loadContactWriteContext: (...args: unknown[]) => mockLoadContactWriteContext(...args),
}));
vi.mock("../use-cases/contactDuplicateScanUseCases.js", () => ({
  invalidateDuplicateScanCache: (...args: unknown[]) => mockInvalidateDuplicateScanCache(...args),
}));
vi.mock("../deps.js", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  tenantUserHasPermission: (...args: unknown[]) => mockTenantUserHasPermission(...args),
}));
vi.mock("@mms/be-core/cache", () => ({
  invalidateMultiTierCache: (...args: unknown[]) => mockInvalidateMultiTierCache(...args),
}));
vi.mock("@mms/be-core/realtime", () => ({
  broadcastTenantUpdate: (...args: unknown[]) => mockBroadcastTenantUpdate(...args),
}));
vi.mock("../systemTags/contactSystemTagUseCases.js", () => ({
  reconcileContactSystemTags: (...args: unknown[]) => mockReconcileContactSystemTags(...args),
}));
vi.mock("@mms/be-core/audit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/be-core/audit")>();
  return {
    ...actual,
    recordModernAuditEvent: (...args: unknown[]) => mockRecordModernAuditEvent(...args),
  };
});

const { buildContactsImportJobLabel, runContactsImportJob } = await import("../use-cases/index.js");

const contacts = (count: number): Array<Record<string, unknown>> =>
  Array.from({ length: count }, (_, index) => ({ firstName: `Contact ${index}` }));

function buildContext(updateProgress = vi.fn().mockResolvedValue(undefined)) {
  return {
    tenant: "demo",
    userId: "u-admin",
    jobId: "job-1",
    updateProgress,
  };
}

describe("runContactsImportJob", () => {
  beforeEach(() => {
    mockUpsertContact.mockReset().mockResolvedValue({ contact: {}, created: true });
    mockTenantUserHasPermission.mockReset().mockResolvedValue(true);
    mockRecordModernAuditEvent.mockReset().mockResolvedValue({});
    mockLoadContactWriteContext.mockReset().mockResolvedValue({
      runtimeDefaults: {
        defaultPhoneCountryCode: "+92",
        phoneLabel: "Mobile",
        emailLabel: "Email",
      },
      countryCodes: [],
      fieldConfig: null,
    });
    mockInvalidateDuplicateScanCache.mockReset().mockResolvedValue(undefined);
    mockBroadcastTenantUpdate.mockReset();
    mockReconcileContactSystemTags.mockReset().mockResolvedValue(0);
  });

  it("imports every contact and reports progress", async () => {
    const updateProgress = vi.fn().mockResolvedValue(undefined);
    const result = await runContactsImportJob(
      { contacts: contacts(12), viewerRole: "admin" },
      buildContext(updateProgress),
    );

    expect(result).toMatchObject({ imported: 12, failed: 0, total: 12 });
    expect(mockUpsertContact).toHaveBeenCalledTimes(12);
    expect(updateProgress).toHaveBeenCalledWith(0, 12);
    expect(updateProgress).toHaveBeenCalledWith(12, 12);
    // Tenant config is read once per batch, not once per contact.
    expect(mockLoadContactWriteContext).toHaveBeenCalledTimes(1);
    expect(mockUpsertContact).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ context: expect.any(Object), batchMode: true }),
    );
    // Per-record side effects are collapsed into one live update + one invalidation.
    expect(mockInvalidateDuplicateScanCache).toHaveBeenCalledTimes(1);
    expect(mockBroadcastTenantUpdate).toHaveBeenCalledWith("demo", "collection", "contacts");
  });

  it("reconciles successfully imported contact ids once", async () => {
    mockUpsertContact
      .mockResolvedValueOnce({ contact: { id: "c-1" }, created: true })
      .mockResolvedValueOnce({ contact: { id: "c-2" }, created: true });

    await runContactsImportJob({ contacts: contacts(2), viewerRole: "admin" }, buildContext());

    expect(mockReconcileContactSystemTags).toHaveBeenCalledTimes(1);
    expect(mockReconcileContactSystemTags).toHaveBeenCalledWith(
      "demo",
      expect.arrayContaining(["c-1", "c-2"]),
      { actorId: "u-admin" },
    );
  });

  it("reconciles relationship targets removed by the import", async () => {
    mockUpsertContact.mockResolvedValueOnce({ contact: { id: "c-1" }, created: true });
    const repo = {
      findSummaryByIds: vi.fn().mockResolvedValue([
        {
          id: "c-1",
          relationshipContacts: [{ contactId: "g-1", relationship: "Guardian" }],
        },
      ]),
    } as unknown as import("../repository/index.js").ContactsRepository;

    await runContactsImportJob(
      { contacts: [{ id: "c-1", firstName: "Ali" }], viewerRole: "admin" },
      buildContext(),
      repo,
    );

    expect(repo.findSummaryByIds).toHaveBeenCalledWith("demo", ["c-1"]);
    expect(mockReconcileContactSystemTags).toHaveBeenCalledWith(
      "demo",
      expect.arrayContaining(["c-1", "g-1"]),
      { actorId: "u-admin" },
    );
  });

  it("counts per-contact failures without aborting the batch", async () => {
    mockUpsertContact
      .mockResolvedValueOnce({ created: true })
      .mockRejectedValueOnce(new Error("Duplicate phone number"))
      .mockResolvedValueOnce({ created: true });

    const result = await runContactsImportJob(
      { contacts: contacts(3), viewerRole: "admin" },
      buildContext(),
    );

    expect(result).toMatchObject({ imported: 2, failed: 1, total: 3 });
    expect(result.failures).toEqual(["Duplicate phone number"]);
    expect(result.errors).toEqual([{ row: 2, reason: "Contact 1: Duplicate phone number" }]);
    expect(mockInvalidateMultiTierCache).toHaveBeenCalledWith({
      tenantId: "demo",
      domain: "contacts",
    });
    expect(mockRecordModernAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceSubdomain: "demo",
        realUserId: "u-admin",
        newState: expect.objectContaining({
          summary: "Imported 2/3 contact(s) (1 failed)",
          action: "contact.import",
        }),
      }),
    );
  });

  it("writes one aggregate audit row for a clean batch", async () => {
    await runContactsImportJob({ contacts: contacts(2), viewerRole: "admin" }, buildContext());

    expect(mockRecordModernAuditEvent).toHaveBeenCalledTimes(1);
    expect(mockRecordModernAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        newState: expect.objectContaining({ summary: "Imported 2 contact(s)" }),
      }),
    );
  });

  it("gates soft-delete restoration on the acting user's current permission", async () => {
    mockTenantUserHasPermission.mockResolvedValueOnce(false);
    await runContactsImportJob({ contacts: contacts(1), viewerRole: "admin" }, buildContext());
    expect(mockTenantUserHasPermission).toHaveBeenCalledWith("demo", "u-admin", "contacts.delete");
    expect(mockUpsertContact).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        canRestore: false,
        language: "en",
        actorId: "u-admin",
      }),
    );

    mockUpsertContact.mockClear();
    await runContactsImportJob({ contacts: contacts(1), viewerRole: "accountant" }, buildContext());
    expect(mockUpsertContact).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        canRestore: true,
        language: "en",
        actorId: "u-admin",
      }),
    );
  });

  it("does not fail the job when the audit append throws", async () => {
    mockRecordModernAuditEvent.mockRejectedValue(new Error("audit down"));

    const result = await runContactsImportJob(
      { contacts: contacts(1), viewerRole: "admin" },
      buildContext(),
    );

    expect(result.imported).toBe(1);
  });

  it("imports all contacts even when they share phone or email without an explicit id", async () => {
    const result = await runContactsImportJob(
      {
        contacts: [
          { firstName: "Ali", phones: [{ label: "Mobile", number: "+923001234567" }] },
          { firstName: "Sara", phones: [{ label: "Mobile", number: "+923001234567" }] },
        ],
        viewerRole: "admin",
      },
      buildContext(),
    );

    expect(result).toMatchObject({ imported: 2, failed: 0, total: 2 });
    expect(mockUpsertContact).toHaveBeenCalledTimes(2);
  });
});

describe("buildContactsImportJobLabel", () => {
  it("summarises a clean and a partial import", () => {
    expect(
      buildContactsImportJobLabel({ imported: 5, failed: 0, total: 5, failures: [], errors: [] }),
    ).toBe("Imported 5 contacts");
    expect(
      buildContactsImportJobLabel({ imported: 3, failed: 2, total: 5, failures: [], errors: [] }),
    ).toBe("Imported 3 of 5 contacts (2 failed)");
  });
});
