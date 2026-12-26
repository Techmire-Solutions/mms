import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFindById = vi.fn();
const mockUpdateStudent = vi.fn();
const mockLoadContacts = vi.fn();
const mockUpsertContact = vi.fn();

vi.mock("@mms/be-core/http", () => ({ getRequestTenant: () => "demo" }));
vi.mock("../repository/studentsRepositoryAdapter.js", () => ({
  studentsRepository: { findById: (...args: unknown[]) => mockFindById(...args) },
}));
vi.mock("../use-cases/studentWriteUseCases.js", () => ({
  updateStudentById: (...args: unknown[]) => mockUpdateStudent(...args),
}));
vi.mock("../deps.js", () => ({
  loadContactsByIdsForTenant: (...args: unknown[]) => mockLoadContacts(...args),
  upsertContact: (...args: unknown[]) => mockUpsertContact(...args),
}));

import { applyStudentImportUpdate } from "../use-cases/studentImportUpdate.js";

const savedContact = {
  id: "c-1",
  name: "Ali Khan",
  firstName: "Ali",
  lastName: "Khan",
  city: "Karachi",
  phones: [{ label: "Mobile", number: "+923001234567", isPrimary: true }],
  emails: [],
};

describe("applyStudentImportUpdate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindById.mockResolvedValue({ id: "s-1", contactId: "c-1", grNumber: "GR-1" });
    mockUpdateStudent.mockResolvedValue({ id: "s-1" });
    mockLoadContacts.mockResolvedValue([savedContact]);
    mockUpsertContact.mockResolvedValue({ contact: savedContact, created: false });
  });

  it("patches only the student columns the row fills in", async () => {
    await applyStudentImportUpdate(
      "s-1",
      { name: "Ali Khan", status: "Active", notes: " " },
      "u-1",
    );

    expect(mockUpdateStudent).toHaveBeenCalledWith("s-1", { status: "active" }, { userId: "u-1" });
    // Same name and no new person fields: the contact is left alone.
    expect(mockUpsertContact).not.toHaveBeenCalled();
  });

  it("adds a new phone beside the saved one and overwrites filled scalars", async () => {
    await applyStudentImportUpdate(
      "s-1",
      { phone: "0300-7654321", city: "Lahore", fatherName: "Yusuf", email: "Ali@Example.com" },
      "u-1",
    );

    const merged = mockUpsertContact.mock.calls[0]?.[0];
    expect(merged.city).toBe("Lahore");
    expect(merged.fatherName).toBe("Yusuf");
    expect(merged.phones).toHaveLength(2);
    expect(merged.phones[0].number).toBe("+923001234567");
    expect(merged.emails).toEqual([
      { label: "Personal", address: "ali@example.com", isPrimary: true },
    ]);
    expect(mockUpsertContact.mock.calls[0]?.[1]).toEqual({ actorId: "u-1" });
  });

  it("does not add a phone that is already saved in another format", async () => {
    await applyStudentImportUpdate("s-1", { phone: "0300 1234567" }, "u-1");

    expect(mockUpsertContact).not.toHaveBeenCalled();
  });

  it("fails the row when the matched student was deleted meanwhile", async () => {
    mockFindById.mockResolvedValue({ id: "s-1", deletedAt: "2026-12-01" });

    await expect(applyStudentImportUpdate("s-1", { city: "Lahore" }, "u-1")).rejects.toThrow(
      "no longer exists",
    );
    expect(mockUpdateStudent).not.toHaveBeenCalled();
  });
});
