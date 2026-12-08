import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";
import type { ContactsRepository } from "../repository/index.js";
import { runWithTenant } from "@mms/be-core/http";

const mockReconcile = vi.fn();
const mockRemoveSystemTags = vi.fn();
const mockInvalidateCache = vi.fn();
const mockInvalidateDuplicateScanCache = vi.fn();
const mockAuditMerged = vi.fn();
const mockAuditBulkTagged = vi.fn();
const mockAuditBulkSaved = vi.fn();
const mockPrepareContactRecord = vi.fn();
const mockValidateContactDynamic = vi.fn();

vi.mock("../systemTags/contactSystemTagUseCases.js", () => ({
  reconcileContactSystemTags: (...args: unknown[]) => mockReconcile(...args),
  removeSystemTagsForContacts: (...args: unknown[]) => mockRemoveSystemTags(...args),
}));
vi.mock("../use-cases/contactDuplicateScanUseCases.js", () => ({
  invalidateDuplicateScanCache: (...args: unknown[]) => mockInvalidateDuplicateScanCache(...args),
}));
vi.mock("../use-cases/contactInferenceUseCases.js", () => ({
  applyContactRelationshipInference: vi.fn(),
}));
vi.mock("../use-cases/contactValidationUseCases.js", () => ({
  assertContactUniqueFields: vi.fn(),
  prepareContactRecord: (...args: unknown[]) => mockPrepareContactRecord(...args),
  validateContactDynamic: (...args: unknown[]) => mockValidateContactDynamic(...args),
  mergeContactPatch: (existing: Contact, patch: Partial<Contact>) => ({ ...existing, ...patch }),
}));
vi.mock("../use-cases/contactAttachmentUrls.js", () => ({
  assertContactAttachmentUrls: vi.fn(),
}));
vi.mock("../use-cases/contactWriteContext.js", () => ({
  loadContactWriteContext: vi.fn().mockResolvedValue({
    runtimeDefaults: {},
    countryCodes: [],
    fieldConfig: null,
  }),
}));
vi.mock("../use-cases/contactWriteAudit.js", () => ({
  auditContactMerged: (...args: unknown[]) => mockAuditMerged(...args),
  auditContactBulkTagged: (...args: unknown[]) => mockAuditBulkTagged(...args),
  auditContactBulkSaved: (...args: unknown[]) => mockAuditBulkSaved(...args),
}));
vi.mock("@mms/db/client", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  runInTransaction: (callback: () => unknown) => callback(),
}));
vi.mock("@mms/be-core/realtime", () => ({
  broadcastCollection: vi.fn(),
}));
vi.mock("@mms/be-core/cache", () => ({
  invalidateMultiTierCache: (...args: unknown[]) => mockInvalidateCache(...args),
}));
vi.mock("@mms/be-core/data/outbox", () => ({
  emitOutboxEvent: vi.fn().mockResolvedValue(undefined),
  emitOutboxEvents: vi.fn().mockResolvedValue(undefined),
}));

const { bulkSaveContacts, bulkTagContacts, mergeContactsById } =
  await import("../use-cases/index.js");

const contact = (id: string, relationshipContactId?: string): Contact =>
  ({
    id,
    firstName: "Ali",
    lastName: "Khan",
    name: "Ali Khan",
    ...(relationshipContactId
      ? { relationshipContacts: [{ contactId: relationshipContactId, relationship: "Guardian" }] }
      : { relationshipContacts: [] }),
  }) as Contact;

describe("bulkSaveContacts", () => {
  beforeEach(() => {
    mockReconcile.mockReset().mockResolvedValue(0);
    mockRemoveSystemTags.mockReset().mockResolvedValue(undefined);
    mockInvalidateCache.mockReset().mockResolvedValue(undefined);
    mockInvalidateDuplicateScanCache.mockReset().mockResolvedValue(undefined);
  });

  it("reconciles the relationship targets the batch replaces", async () => {
    const repo = {
      bulkSave: vi.fn().mockResolvedValue(undefined),
      findSummaryByIds: vi.fn().mockResolvedValue([contact("c-1", "g-1")]),
    } as unknown as ContactsRepository;

    await runWithTenant("demo", () => bulkSaveContacts([contact("c-1")], {}, repo));

    expect(repo.findSummaryByIds).toHaveBeenCalledWith("demo", ["c-1"]);
    expect(mockReconcile).toHaveBeenCalledWith("demo", ["c-1", "g-1"]);
    expect(repo.bulkSave).toHaveBeenCalledWith("demo", [contact("c-1")]);
    expect(mockInvalidateCache).toHaveBeenCalledWith({ tenantId: "demo", domain: "contacts" });
    expect(mockAuditBulkSaved).toHaveBeenCalledWith({
      tenant: "demo",
      contactId: "c-1",
      actorId: undefined,
      action: "update",
    });
  });

  it("still writes when the adapter cannot load prior relationships", async () => {
    const repo = {
      bulkSave: vi.fn().mockResolvedValue(undefined),
    } as unknown as ContactsRepository;

    await runWithTenant("demo", () => bulkSaveContacts([contact("c-1")], {}, repo));

    expect(repo.bulkSave).toHaveBeenCalledTimes(1);
    expect(mockReconcile).toHaveBeenCalledWith("demo", ["c-1"]);
  });
});

describe("mergeContactsById", () => {
  beforeEach(() => {
    mockReconcile.mockReset().mockResolvedValue(0);
    mockRemoveSystemTags.mockReset().mockResolvedValue(undefined);
    mockInvalidateCache.mockReset().mockResolvedValue(undefined);
    mockInvalidateDuplicateScanCache.mockReset().mockResolvedValue(undefined);
    mockAuditMerged.mockReset().mockResolvedValue(undefined);
    mockPrepareContactRecord.mockReset().mockImplementation(async (record: Contact) => record);
    mockValidateContactDynamic.mockReset().mockResolvedValue(undefined);
  });

  function createMergeRepo() {
    const keep = contact("c-keep", "c-delete");
    const other = contact("c-delete", "c-keep");
    return {
      keep,
      other,
      repo: {
        findById: vi.fn(async (_tenant: string, id: string) =>
          id === "c-keep" ? keep : id === "c-delete" ? other : null,
        ),
        save: vi.fn().mockResolvedValue("2026-04-01T09:00:00.000Z"),
        saveIfVersionMatches: vi.fn().mockResolvedValue("2026-04-01T10:00:00.000Z"),
        reparentContactReferences: vi.fn().mockResolvedValue(undefined),
        bulkSave: vi.fn().mockResolvedValue(undefined),
      } as unknown as ContactsRepository,
    };
  }

  it("appends the merge audit inside the write transaction", async () => {
    const { repo } = createMergeRepo();
    const order: string[] = [];
    vi.mocked(repo.save).mockImplementation(async () => {
      order.push("save");
      return "2026-04-01T11:00:00.000Z";
    });
    mockAuditMerged.mockImplementation(async () => {
      order.push("audit");
    });

    await runWithTenant("demo", () =>
      mergeContactsById("c-keep", "c-delete", undefined, "u-admin", repo),
    );

    expect(mockAuditMerged).toHaveBeenCalledWith({
      tenant: "demo",
      keepId: "c-keep",
      deleteId: "c-delete",
      actorId: "u-admin",
    });
    // Committed save first, then the audit row — both before the cache/broadcast steps.
    expect(order).toEqual(["save", "save", "audit"]);
  });
});

describe("bulkTagContacts", () => {
  beforeEach(() => {
    mockReconcile.mockReset().mockResolvedValue(0);
    mockInvalidateCache.mockReset().mockResolvedValue(undefined);
    mockInvalidateDuplicateScanCache.mockReset().mockResolvedValue(undefined);
    mockAuditBulkTagged.mockReset().mockResolvedValue(undefined);
  });

  it("audits every changed contact inside the transaction with its tag diff", async () => {
    const alpha = { ...contact("c-1"), tags: ["Maths"] } as Contact;
    const beta = { ...contact("c-2"), tags: ["Science"] } as Contact;
    const repo = {
      findByIds: vi.fn().mockResolvedValue([alpha, beta]),
      replaceContactTags: vi.fn().mockResolvedValue(2),
    } as unknown as ContactsRepository;

    const result = await runWithTenant("demo", () =>
      bulkTagContacts(
        ["c-1", "c-2"],
        {
          addTags: ["English"],
          removeTags: ["Science"],
          actorId: "u-admin",
        },
        repo,
      ),
    );

    expect(result).toEqual({ updatedCount: 2 });
    expect(mockAuditBulkTagged).toHaveBeenCalledTimes(2);
    expect(mockAuditBulkTagged).toHaveBeenCalledWith({
      tenant: "demo",
      contactId: "c-1",
      actorId: "u-admin",
      addedTags: ["English"],
      removedTags: [],
    });
    expect(mockAuditBulkTagged).toHaveBeenCalledWith({
      tenant: "demo",
      contactId: "c-2",
      actorId: "u-admin",
      addedTags: ["English"],
      removedTags: ["Science"],
    });
    expect(mockInvalidateDuplicateScanCache).toHaveBeenCalledTimes(1);
  });
});

describe("mergeContactsById summary-patch child preservation", () => {
  it("preserves loser's unhydrated child collections (education, attachments) when client sends a summary-hydrated patch", async () => {
    const keepRecord: Contact = {
      id: "c-keep",
      firstName: "Ali",
      name: "Ali",
      updatedAt: "2026-01-01T00:00:00.000Z",
      phones: [{ number: "+923001111111", label: "Mobile" }],
    } as Contact;
    const loserRecord: Contact = {
      id: "c-lose",
      firstName: "Ali",
      name: "Ali",
      updatedAt: "2026-01-01T00:00:00.000Z",
      phones: [{ number: "+923009999999", label: "Work" }],
      education: [{ institution: "Jamia", degree: "Alim" }],
      attachments: [{ name: "cnic.pdf", url: "/api/uploads/demo/cnic.pdf" }],
    } as Contact;
    mockPrepareContactRecord.mockImplementation(async (input: Contact) => input);
    const repo = {
      findById: vi.fn(async (_t: string, id: string) =>
        id === "c-keep" ? keepRecord : loserRecord,
      ),
      save: vi.fn().mockResolvedValue("2026-01-02T00:00:00.000Z"),
      saveIfVersionMatches: vi.fn().mockResolvedValue("2026-01-02T00:00:00.000Z"),
      reparentContactReferences: vi.fn().mockResolvedValue(undefined),
    } as unknown as ContactsRepository;

    // Partial patch omitting `phones` keeps survivor's phones while preserving unhydrated child tabs.
    const summaryPatch = {
      id: "c-keep",
      firstName: "Ali",
      name: "Ali",
    } as Contact;

    const saved = await runWithTenant("demo", () =>
      mergeContactsById("c-keep", "c-lose", summaryPatch, "u-admin", repo, {
        expectedKeepUpdatedAt: "2026-01-01T00:00:00.000Z",
      }),
    );

    expect(saved.phones?.map((p) => p.number)).toEqual(["+923001111111"]);
    expect(saved.education).toEqual([{ institution: "Jamia", degree: "Alim" }]);
    expect(saved.attachments).toEqual([{ name: "cnic.pdf", url: "/api/uploads/demo/cnic.pdf" }]);
  });
});

describe("mergeContactsById multi-duplicate & placeholder sanitization", () => {
  beforeEach(() => {
    mockReconcile.mockReset().mockResolvedValue(0);
    mockRemoveSystemTags.mockReset().mockResolvedValue(undefined);
    mockInvalidateCache.mockReset().mockResolvedValue(undefined);
    mockInvalidateDuplicateScanCache.mockReset().mockResolvedValue(undefined);
    mockAuditMerged.mockReset().mockResolvedValue(undefined);
    mockValidateContactDynamic.mockReset().mockResolvedValue(undefined);
    mockPrepareContactRecord.mockReset().mockImplementation(async (c: Contact) => c);
  });

  it("strips placeholder dashes from optional fields and supports sequential 3-way merge using refreshed updatedAt", async () => {
    const store = new Map<string, Contact>([
      [
        "c-a",
        {
          id: "c-a",
          firstName: "Syed Arham Raza",
          lastName: "Zaidi",
          name: "Syed Arham Raza Zaidi",
          cnic: "—",
          email: "—",
          phones: [{ label: "Mobile", number: "—", countryCode: "+92", isPrimary: true }],
          updatedAt: "2026-01-01T00:00:00.000Z",
        } as Contact,
      ],
      [
        "c-b",
        {
          id: "c-b",
          firstName: "Syed Arham Raza",
          lastName: "Zaidi",
          name: "Syed Arham Raza Zaidi",
          cnic: "—",
          email: "—",
          phones: [],
          updatedAt: "2026-01-01T00:00:00.000Z",
        } as Contact,
      ],
      [
        "c-c",
        {
          id: "c-c",
          firstName: "Syed Arham Raza",
          lastName: "Zaidi",
          name: "Syed Arham Raza Zaidi",
          phones: [{ label: "Mobile", number: "3001234567", countryCode: "+92", isPrimary: true }],
          updatedAt: "2026-01-01T00:00:00.000Z",
        } as Contact,
      ],
    ]);

    let saveTick = 1;
    const repo = {
      findById: vi.fn(async (_tenant: string, id: string) => store.get(id) ?? null),
      save: vi.fn(async (_tenant: string, next: Contact) => {
        const ts = `2026-01-0${++saveTick}T00:00:00.000Z`;
        store.set(String(next.id), { ...next, updatedAt: ts });
        return ts;
      }),
      saveIfVersionMatches: vi.fn(async (_tenant: string, next: Contact, expected: string) => {
        const current = store.get(String(next.id));
        if (!current || current.updatedAt !== expected) return null;
        const ts = `2026-01-0${++saveTick}T00:00:00.000Z`;
        store.set(String(next.id), { ...next, updatedAt: ts });
        return ts;
      }),
      reparentContactReferences: vi.fn().mockResolvedValue(undefined),
    } as unknown as ContactsRepository;

    // 1st merge: B into A
    const afterFirst = await runWithTenant("demo", () =>
      mergeContactsById("c-a", "c-b", undefined, "u-admin", repo, {
        expectedKeepUpdatedAt: "2026-01-01T00:00:00.000Z",
      }),
    );
    expect(afterFirst.cnic).toBeUndefined();
    expect(afterFirst.email).toBeUndefined();
    expect(afterFirst.phones).toEqual([]);
    expect(afterFirst.updatedAt).toBe("2026-01-03T00:00:00.000Z");

    // 2nd merge: C into A using refreshed updatedAt from 1st merge
    const afterSecond = await runWithTenant("demo", () =>
      mergeContactsById("c-a", "c-c", undefined, "u-admin", repo, {
        expectedKeepUpdatedAt: afterFirst.updatedAt,
      }),
    );
    expect(afterSecond.updatedAt).toBe("2026-01-05T00:00:00.000Z");
    expect(afterSecond.phones).toEqual([
      { label: "Mobile", number: "3001234567", countryCode: "+92", isPrimary: true },
    ]);
    expect(mockInvalidateDuplicateScanCache).toHaveBeenCalledTimes(2);
  });
});
