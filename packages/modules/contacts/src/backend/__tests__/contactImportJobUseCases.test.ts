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
  broadcastTenantCollection: (...args: unknown[]) => mockBroadcastTenantUpdate(...args),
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
    mockBroadcastTenantUpdate.mockReset().mockResolvedValue(undefined);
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
      expect.objectContaining({
        context: expect.any(Object),
        batchMode: true,
        allowLegacyPhones: true,
      }),
    );
    // Per-record side effects are collapsed into one live update + one invalidation.
    expect(mockInvalidateDuplicateScanCache).toHaveBeenCalledTimes(1);
    expect(mockBroadcastTenantUpdate).toHaveBeenCalledWith("demo", "contacts");
  });

  it("reports failures on the exact sheet rows and keeps route-rejected records in the total", async () => {
    mockUpsertContact
      .mockResolvedValueOnce({ contact: { id: "c-1" }, created: true })
      .mockRejectedValueOnce(new Error("Email already belongs to another contact"));

    const result = await runContactsImportJob(
      {
        contacts: contacts(2),
        viewerRole: "admin",
        sourceRowOffset: 1,
        rowNumbers: [2, 9],
        preErrors: [{ row: 5, reason: "Bad Card: emails.0.address: Invalid email" }],
        originalTotal: 3,
      },
      buildContext(),
    );

    expect(result).toMatchObject({ imported: 1, failed: 2, total: 3 });
    expect(result.errors).toEqual([
      { row: 5, reason: "Bad Card: emails.0.address: Invalid email" },
      { row: 9, reason: expect.stringContaining("Email already belongs to another contact") },
    ]);
  });

  it("given cached metrics, should finish only after the cache-clearing broadcast completes", async () => {
    // The client refetches the metric cards when the job completes; a broadcast still
    // clearing the Redis metrics would let that refetch read the pre-import snapshot.
    let releaseBroadcast: () => void = () => undefined;
    mockBroadcastTenantUpdate.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        releaseBroadcast = resolve;
      }),
    );
    let finished = false;
    const run = runContactsImportJob(
      { contacts: contacts(2), viewerRole: "admin" },
      buildContext(),
    ).then(() => {
      finished = true;
    });

    await vi.waitFor(() =>
      expect(mockBroadcastTenantUpdate).toHaveBeenCalledWith("demo", "contacts"),
    );
    expect(finished).toBe(false);
    releaseBroadcast();
    await run;
    expect(finished).toBe(true);
  });

  it("given rows that match existing contacts, should count them as updated, not added", async () => {
    // Arrange
    mockUpsertContact
      .mockResolvedValueOnce({ contact: { id: "c-1" }, created: true })
      .mockResolvedValueOnce({ contact: { id: "c-2" }, created: false })
      .mockResolvedValueOnce({ contact: { id: "c-3" }, created: false })
      .mockRejectedValueOnce(new Error("boom"));

    // Act
    const result = await runContactsImportJob(
      { contacts: contacts(4), viewerRole: "admin" },
      buildContext(),
    );

    // Assert
    expect(result).toMatchObject({ imported: 3, added: 1, updated: 2, failed: 1, total: 4 });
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
    const saved = {
      id: "c-1",
      relationshipContacts: [{ contactId: "g-1", relationship: "Guardian" }],
    };
    const repo = {
      findByIds: vi.fn().mockResolvedValue([saved]),
      findSummaryByIds: vi.fn().mockResolvedValue([saved]),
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

  it("given a re-imported export row whose relationship cell holds the linked id, should keep the saved link on update", async () => {
    // Arrange
    mockUpsertContact.mockResolvedValueOnce({ contact: { id: "c-1" }, created: false });
    const saved = {
      id: "c-1",
      name: "Mujtoba Hassan",
      relationshipContacts: [
        { id: "r-1", contactId: "a1abbd5e-99d7-49f9-9210-2dc8421ce5e6", relationship: "Brother" },
      ],
    };
    const repo = {
      findByIds: vi.fn().mockResolvedValue([saved]),
      findSummaryByIds: vi.fn().mockResolvedValue([saved]),
    } as unknown as import("../repository/index.js").ContactsRepository;

    // Act
    await runContactsImportJob(
      {
        contacts: [
          {
            id: "c-1",
            name: "Mujtoba Hassan",
            relationshipContacts: [
              { name: "A1abbd5e-99d7-49f9-9210-2dc8421ce5e6", relationship: "Brother" },
            ],
          },
        ],
        viewerRole: "admin",
      },
      buildContext(),
      repo,
    );

    // Assert
    expect(mockUpsertContact.mock.calls[0][0].relationshipContacts).toEqual([
      { id: "r-1", contactId: "a1abbd5e-99d7-49f9-9210-2dc8421ce5e6", relationship: "Brother" },
    ]);
  });

  it("given blank cells the user chose to erase on a matched row, should empty those saved fields", async () => {
    // Arrange
    mockUpsertContact.mockResolvedValueOnce({ contact: { id: "c-1" }, created: false });
    const saved = { id: "c-1", name: "Syed Ali", cnic: "42101-1234567-1" };
    const repo = {
      findByIds: vi.fn().mockResolvedValue([saved]),
      findSummaryByIds: vi.fn().mockResolvedValue([saved]),
    } as unknown as import("../repository/index.js").ContactsRepository;

    // Act
    await runContactsImportJob(
      {
        contacts: [{ id: "c-1", name: "Syed Ali", _clearedFields: ["cnic"] }],
        viewerRole: "admin",
      },
      buildContext(),
      repo,
    );

    // Assert
    const written = mockUpsertContact.mock.calls[0][0];
    expect(written.cnic).toBe("");
    expect(written).not.toHaveProperty("_clearedFields");
  });

  it("given blank cells on a new row, should create it without writing the blank-column list", async () => {
    // Act
    await runContactsImportJob(
      { contacts: [{ firstName: "New Person", _clearedFields: ["cnic"] }], viewerRole: "admin" },
      buildContext(),
    );

    // Assert
    const written = mockUpsertContact.mock.calls[0][0];
    expect(written).not.toHaveProperty("cnic");
    expect(written).not.toHaveProperty("_clearedFields");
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

  it("given a Drizzle-wrapped unique violation on an email, should report the email that already exists", async () => {
    // Arrange
    mockUpsertContact.mockRejectedValueOnce(
      Object.assign(
        new Error('Failed query: insert into "contact_emails" ("address") values ($1)'),
        {
          cause: {
            code: "23505",
            constraint: "contact_emails_workspace_address_active_uidx",
            detail:
              "Key (workspace_subdomain, lower(address))=(demo, ali@example.com) already exists.",
          },
        },
      ),
    );

    // Act
    const result = await runContactsImportJob(
      { contacts: contacts(1), viewerRole: "admin" },
      buildContext(),
    );

    // Assert
    expect(result.errors).toEqual([
      { row: 1, reason: "Contact 0: Email ali@example.com already belongs to another contact" },
    ]);
  });

  it("given an exported row without an id that matches one existing contact by name and phone, should update that contact instead of creating a clashing one", async () => {
    // Arrange
    const existing = {
      id: "c-ali",
      name: "Ali Khan",
      phones: [{ label: "Mobile", countryCode: "+92", number: "3001234567" }],
    };
    const repo = {
      findActiveContactsMatchingUniqueValues: vi.fn().mockResolvedValue([existing]),
      findByIds: vi.fn().mockResolvedValue([]),
      findSummaryByIds: vi.fn().mockResolvedValue([]),
    };
    const rows = [
      {
        name: "ali khan",
        phones: [{ label: "Mobile", countryCode: "+92", number: "03001234567" }],
      },
      {
        name: "Someone Else",
        phones: [{ label: "Mobile", countryCode: "+92", number: "3001234567" }],
      },
    ];

    // Act
    await runContactsImportJob(
      { contacts: rows, viewerRole: "admin" },
      buildContext(),
      repo as unknown as Parameters<typeof runContactsImportJob>[2],
    );

    // Assert
    expect(repo.findActiveContactsMatchingUniqueValues).toHaveBeenCalledWith(
      "demo",
      { phoneDigits: ["923001234567"], emails: [], scalars: [] },
      [],
    );
    expect(mockUpsertContact.mock.calls[0][0]).toMatchObject({ id: "c-ali", name: "ali khan" });
    expect(mockUpsertContact.mock.calls[1][0]).not.toHaveProperty("id");
  });

  it("given the skip policy, should leave a matched contact untouched and report the row as a duplicate", async () => {
    // Arrange
    const existing = {
      id: "c-ali",
      name: "Ali Khan",
      phones: [{ label: "Mobile", countryCode: "+92", number: "3001234567" }],
    };
    const repo = {
      findActiveContactsMatchingUniqueValues: vi.fn().mockResolvedValue([existing]),
      findByIds: vi.fn().mockResolvedValue([existing]),
      findSummaryByIds: vi.fn().mockResolvedValue([existing]),
    };
    const rows = [
      {
        name: "Ali Khan",
        phones: [{ label: "Mobile", countryCode: "+92", number: "03001234567" }],
      },
      { name: "New Person" },
    ];

    // Act
    const result = await runContactsImportJob(
      { contacts: rows, viewerRole: "admin", existingPolicy: "skip", sourceRowOffset: 1 },
      buildContext(),
      repo as unknown as Parameters<typeof runContactsImportJob>[2],
    );

    // Assert
    expect(mockUpsertContact).toHaveBeenCalledTimes(1);
    expect(mockUpsertContact.mock.calls[0][0]).toMatchObject({ name: "New Person" });
    expect(result).toMatchObject({ imported: 1, skipped: 1, failed: 0, total: 2 });
    expect(result.errors).toEqual([
      {
        row: 2,
        reason: expect.stringContaining("Already exists: Ali Khan"),
        kind: "duplicate",
      },
    ]);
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
      {
        findActiveContactsMatchingUniqueValues: vi.fn().mockResolvedValue([]),
      } as unknown as Parameters<typeof runContactsImportJob>[2],
    );

    expect(result).toMatchObject({ imported: 2, failed: 0, total: 2 });
    expect(mockUpsertContact).toHaveBeenCalledTimes(2);
  });
});

describe("buildContactsImportJobLabel", () => {
  const result = (imported: number, added: number, failed: number, skipped = 0) => ({
    imported,
    added,
    updated: imported - added,
    failed,
    total: imported + failed + skipped,
    failures: [],
    errors: [],
    skipped,
  });

  it("given a clean and a partial import, should say how many were added and updated", () => {
    // Act + Assert
    expect(buildContactsImportJobLabel(result(5, 5, 0))).toBe("Imported 5 contacts (5 added)");
    expect(buildContactsImportJobLabel(result(3, 1, 2))).toBe(
      "Imported 3 of 5 contacts (1 added, 2 updated, 2 failed)",
    );
  });

  it("given skipped duplicates, should count them apart from failures", () => {
    // Act + Assert
    expect(buildContactsImportJobLabel(result(2, 2, 0, 3))).toBe(
      "Imported 2 of 5 contacts (2 added, 3 duplicates skipped)",
    );
  });

  it("given a re-import of existing contacts, should say they were updated, not added", () => {
    // Act + Assert
    expect(buildContactsImportJobLabel(result(100, 0, 0))).toBe(
      "Imported 100 contacts (100 updated)",
    );
  });
});
