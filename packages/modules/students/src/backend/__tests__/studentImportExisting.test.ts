import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudentsRepository } from "../repository/studentsRepository.js";

const mockFindContacts = vi.fn();
const mockLoadContacts = vi.fn();

vi.mock("../deps.js", () => ({
  findContactsMatchingUniqueValues: (...args: unknown[]) => mockFindContacts(...args),
  loadContactsSummaryByIdsForTenant: (...args: unknown[]) => mockLoadContacts(...args),
}));

vi.mock("../repository/studentsRepositoryAdapter.js", () => ({ studentsRepository: {} }));

import {
  describeSkippedStudentDuplicate,
  findExistingStudentsForImport,
} from "../use-cases/studentImportExisting.js";

function fakeRepo(): StudentsRepository {
  return {
    findActiveGrNumberOwners: vi.fn(async () => new Map([["gr-1", "s-1"]])),
    findActiveStudentIdOwners: vi.fn(async () => new Map([["stu-2", "s-2"]])),
    findActiveContactOwners: vi.fn(async () => new Map([["c-3", "s-3"]])),
    findByIds: vi.fn(async (_tenant: string, ids: readonly string[]) =>
      ids.map((id) => ({ id, contactId: `c-${id.slice(2)}`, grNumber: `GR-${id.slice(2)}` })),
    ),
  } as unknown as StudentsRepository;
}

describe("findExistingStudentsForImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindContacts.mockImplementation(async (query: { emails: string[] }) =>
      query.emails.includes("sara@example.com") ? [{ id: "c-3", name: "Sara Bano" }] : [],
    );
    mockLoadContacts.mockImplementation(async (_tenant: string, ids: string[]) =>
      ids.map((id) => ({ id, name: `Person ${id}` })),
    );
  });

  it("matches by GR Number (case-insensitive), Student ID, then an existing student's contact", async () => {
    const matches = await findExistingStudentsForImport(
      "demo",
      [
        { grNumber: " gr-1 " },
        { studentId: "STU-2" },
        { name: "sara bano", email: "sara@example.com" },
        { email: "new@example.com", grNumber: "GR-404" },
      ],
      fakeRepo(),
    );

    expect(matches).toEqual([
      { existingId: "s-1", existingLabel: "Person c-1 (GR GR-1)", matchedOn: "GR Number" },
      { existingId: "s-2", existingLabel: "Person c-2 (GR GR-2)", matchedOn: "Student ID" },
      {
        existingId: "s-3",
        existingLabel: "Person c-3 (GR GR-3)",
        matchedOn: "Phone, email or National ID",
      },
      null,
    ]);
  });

  it("does not treat a differently named person sharing the email as the same student", async () => {
    const matches = await findExistingStudentsForImport(
      "demo",
      [{ name: "Ali Raza", email: "sara@example.com" }],
      fakeRepo(),
    );

    expect(matches).toEqual([null]);
  });

  it("does not probe contacts for rows already matched by a student number", async () => {
    await findExistingStudentsForImport(
      "demo",
      [{ grNumber: "GR-1", email: "sara@example.com" }],
      fakeRepo(),
    );

    expect(mockFindContacts).not.toHaveBeenCalled();
  });

  it("returns nulls without loading students when nothing matches", async () => {
    const repo = fakeRepo();
    const matches = await findExistingStudentsForImport("demo", [{ grNumber: "GR-9" }], repo);

    expect(matches).toEqual([null]);
    expect(repo.findByIds).not.toHaveBeenCalled();
  });

  it("names the existing record in the skip reason", () => {
    expect(
      describeSkippedStudentDuplicate({
        existingId: "s-1",
        existingLabel: "Ali (GR 7)",
        matchedOn: "GR Number",
      }),
    ).toBe("Already exists: Ali (GR 7) (same GR Number) — skipped");
  });
});
