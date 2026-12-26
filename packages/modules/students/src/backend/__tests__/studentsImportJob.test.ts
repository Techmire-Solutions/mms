import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportPipelineContext } from "@mms/contracts";

const mockUpsertContact = vi.fn();
const mockFindContacts = vi.fn();
const mockCreateStudent = vi.fn();
const mockBroadcastCollection = vi.fn();
const mockFindExisting = vi.fn();
const mockApplyUpdate = vi.fn();

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),

  withTenant: async (_tenant: string, cb: () => Promise<unknown>) => cb(),
  withTenantRead: async (_tenant: string, cb: () => Promise<unknown>) => cb(),
}));

vi.mock("../deps.js", () => ({
  upsertContact: (...args: unknown[]) => mockUpsertContact(...args),
  findContactsMatchingUniqueValues: (...args: unknown[]) => mockFindContacts(...args),
  loadContactRuntimeDefaults: async () => ({ defaultPhoneCountryCode: "+92" }),
}));

vi.mock("../use-cases/studentWriteUseCases.js", () => ({
  createStudent: (...args: unknown[]) => mockCreateStudent(...args),
}));

vi.mock("../use-cases/studentImportExisting.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../use-cases/studentImportExisting.js")>()),
  findExistingStudentsForImport: (...args: unknown[]) => mockFindExisting(...args),
}));

vi.mock("../use-cases/studentImportUpdate.js", () => ({
  applyStudentImportUpdate: (...args: unknown[]) => mockApplyUpdate(...args),
}));

vi.mock("@mms/be-core/realtime", () => ({
  broadcastCollection: (...args: unknown[]) => mockBroadcastCollection(...args),
}));

import { hasBackgroundJobRunner } from "@mms/be-core/jobs";
import {
  registerStudentsImportJobRunner,
  studentsImportService,
} from "../services/studentsImportService.js";
import { importStudentRows } from "../use-cases/studentImportUseCases.js";

function context(): ImportPipelineContext {
  return {
    tenant: "demo",
    userId: "u-1",
    jobId: "job-1",
    viewerRole: "admin",
    updateProgress: vi.fn().mockResolvedValue(undefined),
  };
}

describe("students CSV import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindContacts.mockResolvedValue([]);
    mockFindExisting.mockResolvedValue([]);
    mockApplyUpdate.mockResolvedValue(undefined);
    mockUpsertContact.mockResolvedValue({ contact: { id: "c-1" }, created: true });
    mockCreateStudent.mockResolvedValue({ record: { id: "s-1" }, restored: false });
  });

  it("registers a students:import job runner", () => {
    registerStudentsImportJobRunner();

    expect(hasBackgroundJobRunner("students:import")).toBe(true);
  });

  it("exposes an import service bound to the students module", () => {
    expect(typeof studentsImportService.runImport).toBe("function");
    expect(typeof studentsImportService.registerJobRunner).toBe("function");
  });

  it("creates a contact for the row and links the student to it", async () => {
    const result = await importStudentRows(
      [{ name: "Ali Khan", fatherName: "Yusuf Khan", grNumber: "GR-1", phone: "0300-1234567" }],
      context(),
    );

    expect(result).toEqual({ imported: 1, added: 1, updated: 0, errors: undefined });
    expect(mockUpsertContact).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Ali Khan",
        firstName: "Ali",
        fatherName: "Yusuf Khan",
        phone: "0300-1234567",
      }),
    );
    expect(mockCreateStudent).toHaveBeenCalledWith(
      expect.objectContaining({ contactId: "c-1", grNumber: "GR-1" }),
      { actorId: "u-1", deferBroadcast: true },
    );
  });

  it("reuses an existing person instead of forking a duplicate contact", async () => {
    mockFindContacts.mockResolvedValue([{ id: "c-existing", name: "Ali Khan" }]);

    await importStudentRows([{ name: "Ali Khan", email: "ali@example.com" }], context());

    expect(mockUpsertContact).not.toHaveBeenCalled();
    expect(mockCreateStudent).toHaveBeenCalledWith(
      expect.objectContaining({ contactId: "c-existing" }),
      { actorId: "u-1", deferBroadcast: true },
    );
  });

  it("does not link a student to a differently named person who owns the phone", async () => {
    mockFindContacts.mockResolvedValue([
      { id: "c-father", name: "Tariq Mehmood", phones: [{ number: "+923111112222" }] },
    ]);

    const result = await importStudentRows(
      [
        { name: "Usman Tariq", phone: "03111112222" },
        { name: "Sara", grNumber: "GR-3" },
      ],
      context(),
    );

    expect(mockUpsertContact).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: "Usman Tariq" }),
    );
    expect(mockCreateStudent).not.toHaveBeenCalledWith(
      expect.objectContaining({ contactId: "c-father" }),
      expect.anything(),
    );
    expect(result.errors).toEqual([
      expect.objectContaining({
        row: 1,
        reason: expect.stringContaining("Phone Number already belongs to Tariq Mehmood"),
      }),
    ]);
    // The conflict is a row outcome, not a crash: the next row still imports.
    expect(mockCreateStudent).toHaveBeenCalledTimes(1);
  });

  it("rejects a row without a name and keeps going", async () => {
    const result = await importStudentRows(
      [{ grNumber: "GR-2" }, { name: "Sara", grNumber: "GR-3" }],
      context(),
    );

    expect(result.imported).toBe(1);
    expect(result.errors).toEqual([{ row: 1, reason: "Name is required" }]);
    expect(mockCreateStudent).toHaveBeenCalledTimes(1);
  });

  it("numbers row errors against the original file across chunk boundaries", async () => {
    // m3: the pipeline persists one chunk per 200 rows; numbering locally restarted at 1, so a
    // 201st-row failure was reported as row 1.
    const rows = Array.from({ length: 201 }, (_, index) => ({ name: `Student ${index + 1}` }));
    rows[200] = { name: "" } as unknown as { name: string };

    const result = await studentsImportService.runImport(rows, context());

    expect(result.imported).toBe(200);
    expect(result.errors).toEqual([{ row: 201, reason: "Name is required" }]);
  });

  it("defers per-row live pushes and broadcasts once per chunk", async () => {
    // 2a: a 200-row batch used to publish one collection event per imported row.
    const rows = Array.from({ length: 201 }, (_, index) => ({ name: `Student ${index + 1}` }));

    const result = await studentsImportService.runImport(rows, context());

    expect(result.imported).toBe(201);
    expect(mockCreateStudent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ deferBroadcast: true }),
    );
    // Two chunks (200 + 1) → two broadcasts, not 201.
    expect(mockBroadcastCollection).toHaveBeenCalledTimes(2);
  });

  it("offsets row errors by the chunk position passed in the context", async () => {
    const result = await importStudentRows([{ name: "" }], { ...context(), offset: 200 });

    expect(result.errors).toEqual([{ row: 201, reason: "Name is required" }]);
  });

  it("rejects an unknown status before touching the database", async () => {
    const result = await importStudentRows([{ name: "Ali", status: "graduated-ish" }], context());

    expect(result.imported).toBe(0);
    expect(result.errors?.[0]?.reason).toContain("Invalid status");
    expect(mockUpsertContact).not.toHaveBeenCalled();
  });

  it("collects a student-creation failure without failing the batch", async () => {
    mockCreateStudent
      .mockRejectedValueOnce(new Error("A student with this GR number already exists."))
      .mockResolvedValueOnce({ record: { id: "s-2" }, restored: false });

    const result = await importStudentRows(
      [
        { name: "Ali", grNumber: "GR-1" },
        { name: "Sara", grNumber: "GR-2" },
      ],
      context(),
    );

    expect(result.imported).toBe(1);
    expect(result.errors).toEqual([
      { row: 1, reason: "A student with this GR number already exists." },
    ]);
  });

  it("skips a row that matches a saved student by default and names the existing record", async () => {
    mockFindExisting.mockResolvedValueOnce([
      { row: 1, existingId: "s-9", existingLabel: "Ali Khan (GR GR-1)", matchedOn: "GR Number" },
    ]);

    const result = await importStudentRows([{ name: "Ali Khan", grNumber: "GR-1" }], context());

    expect(result.imported).toBe(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors?.[0]).toMatchObject({ row: 1, kind: "duplicate" });
    expect(result.errors?.[0]?.reason).toContain("Ali Khan (GR GR-1)");
    expect(mockCreateStudent).not.toHaveBeenCalled();
    expect(mockApplyUpdate).not.toHaveBeenCalled();
    expect(mockUpsertContact).not.toHaveBeenCalled();
  });

  it("updates the matched student instead of creating one when the user chose update", async () => {
    mockFindExisting.mockResolvedValueOnce([
      { row: 1, existingId: "s-9", existingLabel: "Ali Khan", matchedOn: "GR Number" },
    ]);

    const result = await importStudentRows(
      [{ name: "Ali Khan", grNumber: "GR-1", city: "Lahore" }],
      {
        ...context(),
        existingPolicy: "update",
      },
    );

    expect(result).toEqual({ imported: 1, added: 0, updated: 1, errors: undefined });
    expect(mockApplyUpdate).toHaveBeenCalledWith(
      "s-9",
      expect.objectContaining({ city: "Lahore" }),
      "u-1",
    );
    expect(mockCreateStudent).not.toHaveBeenCalled();
  });
});
