import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@mms/contracts";

const mocks = vi.hoisted(() => ({
  upsertContact: vi.fn(),
  createStudent: vi.fn(),
  findOwners: vi.fn(),
  loadContacts: vi.fn(),
  bulkEnroll: vi.fn(),
  repo: {
    findWorkspaceTimezone: vi.fn(async () => "Asia/Karachi"),
    findApplicationsByIdsTx: vi.fn(),
    findActivelyEnrolledStudentIds: vi.fn(async () => new Set<string>()),
    findLatestEnrollmentId: vi.fn(async () => "e-1"),
    updateApplicationTx: vi.fn(async () => undefined),
  },
}));

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),
  withTenant: (_tenant: string, run: (tx: unknown) => unknown) => run({}),
  withTenantRead: (_tenant: string, run: (tx: unknown) => unknown) => run({}),
}));
vi.mock("@mms/be-core/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/be-core/audit")>()),
  recordModernAuditEvent: vi.fn(async () => undefined),
}));
vi.mock("../deps.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../deps.js")>()),
  upsertContact: mocks.upsertContact,
  createStudent: mocks.createStudent,
  findContactsMatchingUniqueValues: mocks.findOwners,
  loadContactsByIds: mocks.loadContacts,
  loadContactRuntimeDefaults: async () => ({ defaultPhoneCountryCode: "+92" }),
}));
vi.mock("../repository/admissionsRepositoryAdapter.js", () => ({
  admissionsRepository: mocks.repo,
}));
vi.mock("../use-cases/enrollmentBulkEnroll.js", () => ({
  bulkEnrollStudentsIntoClass: mocks.bulkEnroll,
}));

const { approveApplications } = await import("../use-cases/admissionsApprove.js");

const application = {
  id: "app-1",
  status: "submitted",
  fullName: "Ali Khan",
  guardianName: "Rahman Khan",
  gender: "male",
  dateOfBirth: "2015-01-01",
  phone: "03001234567",
  sessionId: "s-1",
  classId: "c-1",
};

describe("approveApplications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.repo.findApplicationsByIdsTx.mockResolvedValue([application]);
    mocks.upsertContact.mockImplementation(async (contact: { id: string }) => ({ contact }));
    mocks.findOwners.mockResolvedValue([]);
    mocks.loadContacts.mockResolvedValue([]);
    mocks.createStudent.mockResolvedValue({ record: { id: "st-1" } });
    mocks.bulkEnroll.mockResolvedValue({ succeeded: 1 });
  });

  it("does not hold the applicant or guardian to the workspace's required contact fields", async () => {
    const user = { id: "u-1", role: "admin" } as User;
    const outcome = await approveApplications("demo", ["app-1"], { actorUserId: "u-1", user });

    expect(outcome).toEqual({ updated: 1, failures: [] });
    expect(mocks.upsertContact).toHaveBeenCalledTimes(2);
    for (const [, options] of mocks.upsertContact.mock.calls) {
      expect(options).toEqual({ user, allowMissingRequired: true });
    }
  });

  it("records the approval day as the registration date", async () => {
    await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });
    const [student] = mocks.createStudent.mock.calls[0] as [Record<string, unknown>];
    expect(student.registeredDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(student.registeredDate).toBe(student.enrollmentDate);
  });

  it("links the parent who applied with their own saved number instead of failing", async () => {
    mocks.findOwners.mockResolvedValue([
      { id: "dad", name: "rahman  KHAN", phones: [{ number: "+923001234567" }] },
    ]);
    const outcome = await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });

    expect(outcome).toEqual({ updated: 1, failures: [] });
    expect(mocks.upsertContact).toHaveBeenCalledTimes(1);
    const [contact] = mocks.upsertContact.mock.calls[0] as [Record<string, unknown>];
    expect(contact).toMatchObject({
      name: "Ali Khan",
      phone: undefined,
      notes: undefined,
      relationshipContacts: [{ contactId: "dad", relationship: "guardian" }],
    });
    expect(mocks.createStudent.mock.calls[0]?.[0]).toMatchObject({ guardianContactId: "dad" });
  });

  it("gives a second child the first child's guardian when both share a phone and email", async () => {
    mocks.repo.findApplicationsByIdsTx.mockResolvedValue([
      { ...application, email: "Home@x.com", previousMadrasa: "Noor" },
    ]);
    mocks.findOwners.mockResolvedValue([
      {
        id: "first-child",
        name: "Sara Khan",
        phones: [{ number: "+923001234567" }],
        relationshipContacts: [
          { contactId: "other", name: "Rahman Khan", relationship: "child" },
          { contactId: "dad", name: "Rahman Khan", relationship: "Guardian" },
        ],
      },
    ]);
    await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });

    expect(mocks.findOwners).toHaveBeenCalledWith({ emails: ["home@x.com"] });
    expect(mocks.upsertContact).toHaveBeenCalledTimes(1);
    expect(mocks.upsertContact.mock.calls[0]?.[0]).toMatchObject({
      phone: undefined,
      email: undefined,
      relationshipContacts: [{ contactId: "dad" }],
      notes: [
        "Previous madrasa: Noor",
        "Phone on the application: 03001234567 (saved for Sara Khan)",
        "Email on the application: Home@x.com (saved for Sara Khan)",
      ].join("\n"),
    });
  });

  it("does not link a stranger who holds the number, and still creates the named guardian", async () => {
    mocks.findOwners.mockResolvedValue([
      { id: "x", name: "Someone Else", phones: [{ number: "+923001234567" }] },
    ]);
    await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });
    expect(mocks.upsertContact).toHaveBeenCalledTimes(2);
    expect(mocks.upsertContact.mock.calls[0]?.[0]).toMatchObject({ name: "Rahman Khan" });
    expect(mocks.upsertContact.mock.calls[1]?.[0]).toMatchObject({ phone: undefined });
  });

  it("saves the phone and email on the new guardian, not on the student", async () => {
    mocks.repo.findApplicationsByIdsTx.mockResolvedValue([{ ...application, email: "a@x.com" }]);
    await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });
    expect(mocks.upsertContact.mock.calls[0]?.[0]).toMatchObject({
      name: "Rahman Khan",
      phone: "03001234567",
      email: "a@x.com",
    });
    expect(mocks.upsertContact.mock.calls[1]?.[0]).toMatchObject({
      name: "Ali Khan",
      phone: undefined,
      email: undefined,
    });
  });

  it("notes a new email instead of changing a saved guardian", async () => {
    mocks.repo.findApplicationsByIdsTx.mockResolvedValue([{ ...application, email: "new@x.com" }]);
    mocks.findOwners.mockImplementation(async (values: { emails?: string[] }) =>
      values.emails
        ? []
        : [{ id: "dad", name: "Rahman Khan", phones: [{ number: "+923001234567" }] }],
    );
    await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });
    expect(mocks.upsertContact).toHaveBeenCalledTimes(1);
    expect(mocks.upsertContact.mock.calls[0]?.[0]).toMatchObject({
      name: "Ali Khan",
      notes: "Email on the application: new@x.com (not yet saved for Rahman Khan)",
    });
  });

  it("refuses an applicant who already owns the number", async () => {
    mocks.findOwners.mockResolvedValue([
      { id: "x", name: "Ali Khan", phones: [{ number: "+923001234567" }] },
    ]);
    const outcome = await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });
    expect(outcome.failures[0]?.message).toContain("Ali Khan is already saved");
    expect(mocks.upsertContact).not.toHaveBeenCalled();
  });

  it("refuses an applicant who is already this guardian's child", async () => {
    mocks.findOwners.mockResolvedValue([
      { id: "dad", name: "Rahman Khan", phones: [{ number: "+923001234567" }] },
    ]);
    mocks.loadContacts.mockImplementation(async (ids: string[]) =>
      ids[0] === "dad"
        ? [{ id: "dad", relationshipContacts: [{ contactId: "kid", relationship: "Dependent" }] }]
        : [{ id: "kid", name: "ali khan" }],
    );
    const outcome = await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });
    expect(outcome).toMatchObject({ updated: 0, failures: [{ id: "app-1" }] });
    expect(mocks.createStudent).not.toHaveBeenCalled();
  });

  it("ignores a near match whose number is different", async () => {
    mocks.findOwners.mockResolvedValue([
      { id: "x", name: "Rahman Khan", phones: [{ number: "+443001234567" }] },
    ]);
    await approveApplications("demo", ["app-1"], { actorUserId: "u-1" });
    expect(mocks.upsertContact.mock.calls[0]?.[0]).toMatchObject({
      name: "Rahman Khan",
      phone: "03001234567",
    });
  });
});
