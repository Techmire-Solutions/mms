import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@mms/contracts";

const mocks = vi.hoisted(() => ({
  upsertContact: vi.fn(),
  createStudent: vi.fn(),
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
});
