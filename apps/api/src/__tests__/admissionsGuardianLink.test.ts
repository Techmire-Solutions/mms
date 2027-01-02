import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({ upsertContact: vi.fn() }));

vi.mock("@mms/mod-contacts/backend/use-cases", () => ({
  upsertContact: mocks.upsertContact,
}));
vi.mock("@mms/mod-enrollments/backend/deps", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-enrollments/backend/deps")>()),
  upsertContact: mocks.upsertContact,
}));

const { createGuardianContact, guardianRelationships, GUARDIAN_RELATIONSHIP } =
  await import("@mms/mod-enrollments/backend/use-cases");

describe("createGuardianContact", () => {
  beforeEach(() => {
    mocks.upsertContact.mockReset();
    mocks.upsertContact.mockImplementation(async (contact: { id: string }) => ({
      contact,
      created: true,
    }));
  });

  it("creates a contact carrying the guardian's name", async () => {
    const id = await createGuardianContact("Abdul Rahman Khan", undefined);
    expect(id).toBeTruthy();
    const [contact] = mocks.upsertContact.mock.calls[0] as [
      { name: string; firstName: string; lastName?: string; phone?: string },
    ];
    expect(contact.name).toBe("Abdul Rahman Khan");
    expect(contact.firstName).toBe("Abdul");
    expect(contact.lastName).toBe("Rahman Khan");
  });

  it("saves the application's phone and email on the guardian", async () => {
    await createGuardianContact("Abdul Rahman Khan", undefined, {
      phone: "0300",
      email: "a@x.com",
    });
    const [contact] = mocks.upsertContact.mock.calls[0] as [{ phone?: string; email?: string }];
    expect(contact).toMatchObject({ phone: "0300", email: "a@x.com" });
  });

  it("handles a single-word name without inventing a surname", async () => {
    await createGuardianContact("Rahman", undefined);
    const [contact] = mocks.upsertContact.mock.calls[0] as [
      { firstName: string; lastName?: string },
    ];
    expect(contact.firstName).toBe("Rahman");
    expect(contact.lastName).toBeUndefined();
  });

  it("does not hold a name-only guardian to the workspace's required contact fields", async () => {
    await createGuardianContact("Abdul Rahman Khan", undefined);
    expect(mocks.upsertContact.mock.calls[0]?.[1]).toEqual({ allowMissingRequired: true });
  });

  it("returns null for a blank name and creates nothing", async () => {
    expect(await createGuardianContact("   ", undefined)).toBeNull();
    expect(mocks.upsertContact).not.toHaveBeenCalled();
  });
});

describe("guardianRelationships", () => {
  it("links the guardian contact under the guardian relationship label", () => {
    const rows = guardianRelationships("guardian-1", " Abdul Rahman ");
    expect(rows).toEqual([
      { contactId: "guardian-1", name: "Abdul Rahman", relationship: GUARDIAN_RELATIONSHIP },
    ]);
  });

  it("returns undefined when there is no guardian contact to link", () => {
    expect(guardianRelationships(null, "Abdul Rahman")).toBeUndefined();
  });
});
