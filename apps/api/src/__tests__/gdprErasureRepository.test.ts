import { describe, expect, it, vi } from "vitest";
import type { DbClient } from "@mms/db/client";
import { pseudonymizeContactRow } from "../db/repositories/gdprErasureRepository.js";

describe("pseudonymizeContactRow", () => {
  it("erases the father's name with the contact's other identifying values", async () => {
    const set = vi.fn(() => ({ where: vi.fn(async () => undefined) }));
    const db = { update: vi.fn(() => ({ set })) } as unknown as DbClient;

    await pseudonymizeContactRow(db, "demo", "c-1", new Date("2026-01-01T00:00:00Z"));

    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ fatherName: null, dob: null, cnic: null }),
    );
  });
});
